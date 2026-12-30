import "server-only";

import { PrismaAdapter } from "@auth/prisma-adapter";
import type { DefaultSession, NextAuthConfig } from "next-auth";
import type { Provider } from "next-auth/providers";
import Google from "next-auth/providers/google";
import Resend from "next-auth/providers/resend";

import { env } from "~/env";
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

const DAY = 24 * 60 * 60;
const MAGIC_LINK_MAX_AGE = DAY;
const MAGIC_LINK_WINDOW = 10 * 60;
const MAGIC_LINKS_PER_WINDOW = 3;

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
 * Límite por correo, no por IP: lo que hay que evitar es que alguien use el
 * formulario para llenarle la bandeja a otra persona. La fecha de creación se
 * deduce del vencimiento, que siempre está a un día.
 */
async function exceedsMagicLinkLimit(email: string) {
  const recent = await db.verificationToken.count({
    where: {
      identifier: email,
      expires: {
        gt: new Date(
          Date.now() + (MAGIC_LINK_MAX_AGE - MAGIC_LINK_WINDOW) * 1000,
        ),
      },
    },
  });
  return recent >= MAGIC_LINKS_PER_WINDOW;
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
        if (await exceedsMagicLinkLimit(user.email)) {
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
