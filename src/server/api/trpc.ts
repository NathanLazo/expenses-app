/**
 * YOU PROBABLY DON'T NEED TO EDIT THIS FILE, UNLESS:
 * 1. You want to modify request context (see Part 1).
 * 2. You want to create a new middleware or type of procedure (see Part 3).
 *
 * TL;DR - This is where all the tRPC server stuff is created and plugged in. The pieces you will
 * need to use are documented accordingly near the end.
 */
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { ZodError } from "zod";

import { auth } from "~/server/auth";
import { db } from "~/server/db";
import { materializeDueCharges } from "~/server/recurring/charges";
import {
  canManage,
  isStalePage,
  resolveViewer,
  STALE_PAGE_MESSAGE,
  type Viewer,
} from "~/server/workspace/viewer";

/** Ejecuta `task` a lo más una vez, la pidan cuantos la pidan. */
function once<T>(task: () => Promise<T>) {
  let pending: Promise<T> | undefined;
  return () => (pending ??= task());
}

/**
 * 1. CONTEXT
 *
 * Se arma una vez por petición HTTP, y una petición puede traer varios
 * procedimientos juntos. Por eso el espacio de trabajo y la puesta al día de
 * las suscripciones se resuelven la primera vez que alguien los pide y se
 * comparten con el resto del lote.
 */
export const createTRPCContext = async (opts: { headers: Headers }) => {
  const session = await auth();
  const getViewer = once(async () =>
    session?.user ? resolveViewer(db, session) : null,
  );

  return {
    db,
    session,
    getViewer,
    catchUpCharges: once(async () => {
      const viewer = await getViewer();
      if (!viewer) return;

      try {
        await materializeDueCharges(db, viewer);
      } catch (error) {
        // Un tropiezo aquí no debe tirar la lectura: la siguiente petición lo
        // vuelve a intentar.
        console.error("[recurring] no se pudieron registrar cobros", error);
      }
    }),
    ...opts,
  };
};

export type TRPCContext = Awaited<ReturnType<typeof createTRPCContext>>;

/**
 * 2. INITIALIZATION
 *
 * This is where the tRPC API is initialized, connecting the context and transformer. We also parse
 * ZodErrors so that you get typesafety on the frontend if your procedure fails due to validation
 * errors on the backend.
 */
const t = initTRPC.context<typeof createTRPCContext>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      data: {
        ...shape.data,
        zodError:
          error.cause instanceof ZodError ? error.cause.flatten() : null,
      },
    };
  },
});

/**
 * Create a server-side caller.
 *
 * @see https://trpc.io/docs/server/server-side-calls
 */
export const createCallerFactory = t.createCallerFactory;

/**
 * 3. ROUTER & PROCEDURE (THE IMPORTANT BIT)
 *
 * These are the pieces you use to build your tRPC API. You should import these a lot in the
 * "/src/server/api/routers" directory.
 */

/**
 * This is how you create new routers and sub-routers in your tRPC API.
 *
 * @see https://trpc.io/docs/router
 */
export const createTRPCRouter = t.router;

/**
 * Middleware for timing procedure execution and adding an artificial delay in development.
 *
 * You can remove this if you don't like it, but it can help catch unwanted waterfalls by simulating
 * network latency that would occur in production but not in local development.
 */
const timingMiddleware = t.middleware(async ({ next, path }) => {
  const start = Date.now();

  if (t._config.isDev) {
    // artificial delay in dev
    const waitMs = Math.floor(Math.random() * 400) + 100;
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }

  const result = await next();

  const end = Date.now();
  console.log(`[TRPC] ${path} took ${end - start}ms to execute`);

  return result;
});

/** Sin sesión. Hoy no la usa ningún procedimiento con datos. */
export const publicProcedure = t.procedure.use(timingMiddleware);

/** Requiere sesión, pero no un espacio: crear el primero, ver invitaciones. */
export const protectedProcedure = publicProcedure.use(({ ctx, next }) => {
  if (!ctx.session?.user) throw new TRPCError({ code: "UNAUTHORIZED" });
  return next({ ctx: { session: ctx.session } });
});

/**
 * Base de todo lo que toca datos. `ctx.viewer` trae el espacio y el rol ya
 * verificados contra la base; toda consulta filtra por `ctx.viewer.workspaceId`.
 */
export const workspaceProcedure = protectedProcedure.use(
  async ({ ctx, next }) => {
    const viewer = await ctx.getViewer();
    if (!viewer) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "Crea un espacio de trabajo para empezar",
      });
    }
    if (isStalePage(ctx.headers, viewer)) {
      throw new TRPCError({ code: "CONFLICT", message: STALE_PAGE_MESSAGE });
    }
    return next({ ctx: { viewer } });
  },
);

/** Lecturas de movimientos: antes registran los cobros que ya vencieron. */
export const ledgerProcedure = workspaceProcedure.use(async ({ ctx, next }) => {
  await ctx.catchUpCharges();
  return next();
});

function assertCanWrite({ access }: Viewer) {
  if (!access.canWrite) {
    throw new TRPCError({
      code: "PAYMENT_REQUIRED",
      message: "Tu espacio está en modo lectura. Activa el plan para continuar",
    });
  }
}

/** Escrituras de movimientos. Con el plan vencido el espacio es de lectura. */
export const writeProcedure = workspaceProcedure.use(({ ctx, next }) => {
  assertCanWrite(ctx.viewer);
  return next();
});

const requireRole = (allowed: (viewer: Viewer) => boolean, message: string) =>
  workspaceProcedure.use(({ ctx, next }) => {
    if (!allowed(ctx.viewer)) {
      throw new TRPCError({ code: "FORBIDDEN", message });
    }
    return next();
  });

/** Ajustes del espacio y miembros. */
export const adminProcedure = requireRole(
  (viewer) => canManage(viewer.role),
  "Sólo quien administra el espacio puede hacer esto",
);

/** Configurar e invitar. En modo lectura todavía se puede quitar gente, salir,
 *  borrar el espacio y pagar, que no pasan por aquí. */
export const adminWriteProcedure = adminProcedure.use(({ ctx, next }) => {
  assertCanWrite(ctx.viewer);
  return next();
});

/** Cobro, roles y borrado del espacio. */
export const ownerProcedure = requireRole(
  (viewer) => viewer.role === "OWNER",
  "Sólo la cuenta dueña del espacio puede hacer esto",
);
