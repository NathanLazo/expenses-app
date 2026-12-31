import "server-only";

import { PrismaAdapter } from "@auth/prisma-adapter";
import type { DefaultSession, NextAuthConfig } from "next-auth";
import type { Provider } from "next-auth/providers";
import Google from "next-auth/providers/google";
import Resend from "next-auth/providers/resend";
import { headers } from "next/headers";

import { env } from "~/env";
import { fingerprint, hasRoom, HOUR, MINUTE } from "~/server/counters";
import { db } from "~/server/db";
import { sendMagicLink } from "~/server/email/messages";

declare module "next-auth" {
  interface Session extends DefaultSession {
    sessionId: string;
    activeWorkspaceId: string | null;
    user: {
      id: string;
      email: string;
      name: string | null;
      image: string | null;
    };
  }
}

/** Columnas propias de la tabla `sessions` que el adaptador lee completas. */
type SessionRow = { id: string; activeWorkspaceId: string | null };

/** Auth.js mide en segundos. */
const DAY = 24 * 60 * 60;
const MAGIC_LINK_MAX_AGE = DAY;

const providers: Provider[] = [];

if (env.AUTH_GOOGLE_ID && env.AUTH_GOOGLE_SECRET) {
  providers.push(
    Google({
      clientId: env.AUTH_GOOGLE_ID,
      clientSecret: env.AUTH_GOOGLE_SECRET,
      // Quien entró primero con enlace por correo y luego con Google es la
      // misma persona. Es seguro porque `signIn` exige que Google haya
      // verificado ese correo.
      allowDangerousEmailAccountLinking: true,
      // No se guarda ningún token: para iniciar sesión no hacen falta.
      account: () => undefined,
    }),
  );
}

if (env.RESEND_API_KEY && env.EMAIL_FROM) {
  providers.push(
    Resend({
      apiKey: env.RESEND_API_KEY,
      from: env.EMAIL_FROM,
      maxAge: MAGIC_LINK_MAX_AGE,
      sendVerificationRequest: ({ identifier, url }) =>
        sendMagicLink({ to: identifier, url }),
    }),
  );
}

/** Qué formas de entrar ofrece la pantalla de acceso. */
export const signInMethods = {
  google: Boolean(env.AUTH_GOOGLE_ID && env.AUTH_GOOGLE_SECRET),
  email: Boolean(env.RESEND_API_KEY && env.EMAIL_FROM),
};

/**
 * Por correo, para que nadie use el formulario para llenarle la bandeja a otra
 * persona. Por IP, para que no lo use contra muchas a la vez; con margen, porque
 * una oficina entera sale por la misma.
 */
async function canSendMagicLink(email: string) {
  const forwarded = (await headers()).get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim();

  const rooms = await Promise.all([
    hasRoom(db, {
      key: `login:email:${fingerprint(email.toLowerCase())}`,
      limit: 3,
      window: 10 * MINUTE,
    }),
    ip
      ? hasRoom(db, {
          key: `login:ip:${fingerprint(ip)}`,
          limit: 20,
          window: HOUR,
        })
      : true,
  ]);
  return rooms.every(Boolean);
}

export const authConfig = {
  adapter: PrismaAdapter(db),
  providers,
  secret: env.AUTH_SECRET,
  session: { strategy: "database", maxAge: 30 * DAY, updateAge: DAY },
  pages: {
    signIn: "/login",
    // Auth.js le agrega `?provider=resend&type=email`; la pantalla de acceso lo
    // reconoce y muestra "revisa tu correo".
    verifyRequest: "/login",
    error: "/login",
  },
  callbacks: {
    async signIn({ user, account, profile, email }) {
      if (account?.provider === "google") {
        return profile?.email_verified === true;
      }

      if (email?.verificationRequest) {
        if (!user.email) return false;
        if (!(await canSendMagicLink(user.email))) {
          return "/login?error=Limite";
        }
      }

      return true;
    },

    /**
     * Lo que sale de aquí es lo que responde `/api/auth/session` al navegador.
     * Se arma campo por campo porque `session` trae la fila completa, incluido
     * `sessionToken`: devolverla dejaría la cookie httpOnly legible desde JS.
     */
    session({ session, user }) {
      const row = session as unknown as SessionRow;

      return {
        expires: session.expires,
        sessionId: row.id,
        activeWorkspaceId: row.activeWorkspaceId,
        user: {
          id: user.id,
          email: user.email,
          name: user.name ?? null,
          image: user.image ?? null,
        },
      };
    },
  },
} satisfies NextAuthConfig;
