import { z } from "zod";

import { afterResponse } from "~/server/after-response";
import { respond } from "~/server/api/contract";
import {
  adminWriteProcedure,
  createTRPCRouter,
  ownerProcedure,
  protectedProcedure,
} from "~/server/api/trpc";
import { deleteReceipts } from "~/server/blob";
import { removeReminderEvents } from "~/server/calendar/service";
import { listMyInvitations } from "~/server/workspace/members";
import {
  createWorkspace,
  deleteWorkspace,
  findLegacyData,
  listWorkspaces,
  renameWorkspace,
  switchWorkspace,
} from "~/server/workspace/service";
import { currencyInput, timeZoneInput } from "./settings";

const nameInput = z.string().trim().min(1).max(40);

export const useWorkspaces = createTRPCRouter({
  /** Quién soy, en qué espacio estoy y qué puedo hacer ahí. Es lo que la
   *  interfaz usa para decidir qué mostrar; el permiso real lo pone el servidor
   *  en cada procedimiento. */
  getSession: protectedProcedure.query(({ ctx }) =>
    respond({ ok: "Sesión", error: "No se pudo leer la sesión" }, async () => {
      const [viewer, workspaces, invitations] = await Promise.all([
        ctx.getViewer(),
        listWorkspaces(ctx.db, ctx.session.user.id),
        listMyInvitations(ctx.db, ctx.session),
      ]);

      return {
        user: ctx.session.user,
        workspaces,
        invitations,
        current: viewer && {
          id: viewer.workspaceId,
          name: viewer.workspaceName,
          role: viewer.role,
          access: viewer.access,
        },
      };
    }),
  ),

  /** Qué ofrecer a quien todavía no tiene un espacio. */
  getOnboarding: protectedProcedure.query(({ ctx }) =>
    respond(
      { ok: "Bienvenida", error: "No se pudo preparar la bienvenida" },
      async () => {
        const [legacy, invitations] = await Promise.all([
          findLegacyData(ctx.db, ctx.session),
          listMyInvitations(ctx.db, ctx.session),
        ]);
        return { legacy, invitations };
      },
    ),
  ),

  create: protectedProcedure
    .input(
      z.object({
        name: nameInput,
        currency: currencyInput,
        timeZone: timeZoneInput,
      }),
    )
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Espacio creado", error: "No se pudo crear el espacio" },
        () => createWorkspace(ctx.db, ctx.session, input),
      ),
    ),

  switch: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Espacio cambiado", error: "No se pudo cambiar de espacio" },
        () => switchWorkspace(ctx.db, ctx.session, input.id),
      ),
    ),

  rename: adminWriteProcedure
    .input(z.object({ name: nameInput }))
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Nombre guardado", error: "No se pudo cambiar el nombre" },
        () => renameWorkspace(ctx.db, ctx.viewer, input.name),
      ),
    ),

  delete: ownerProcedure
    .input(z.object({ confirmation: z.string().max(60) }))
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Espacio borrado", error: "No se pudo borrar el espacio" },
        async () => {
          const leftovers = await deleteWorkspace(
            ctx.db,
            ctx.viewer,
            input.confirmation,
          );
          afterResponse("workspace", async () => {
            await deleteReceipts(leftovers.images);
            await removeReminderEvents(ctx.db, leftovers.reminders);
          });
          return { deleted: true };
        },
      ),
    ),
});
