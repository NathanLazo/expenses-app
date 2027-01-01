import "server-only";

import { PrismaAdapter } from "@auth/prisma-adapter";
import type { NextAuthConfig } from "next-auth";

import { env } from "~/env";
import { isPlatformOwner } from "~/server/billing/config";
import { db } from "~/server/db";
import { SESSION_COOKIE, SESSION_DAYS } from "./session";

declare module "next-auth" {
  interface Session {
    sessionId: string;
    activeWorkspaceId: string | null;
    user: {
      id: string;
      email: string;
      name: string | null;
      isPlatformOwner: boolean;
    };
  }
}

/** El adaptador lee las filas completas, pero sus tipos no traen las columnas
 *  propias. */
type Rows = {
  session: { id: string; activeWorkspaceId: string | null };
  user: { isPlatformOwner: boolean };
};

/** Auth.js mide en segundos. */
const SESSION_AGE = SESSION_DAYS * 24 * 60 * 60;

/**
 * Auth.js lee y cierra la sesión. No lleva proveedores: el suyo para
 * contraseñas no funciona con sesiones en la base, y de ellas dependen cerrar
 * una sesión robada y que cada dispositivo recuerde su espacio. Quien abre la
 * sesión es `openSession`.
 */
export const authConfig = {
  adapter: PrismaAdapter(db),
  providers: [],
  secret: env.AUTH_SECRET,
  session: {
    strategy: "database",
    maxAge: SESSION_AGE,
    // Igual a su duración para que no se renueve: la cookie no lo haría.
    updateAge: SESSION_AGE,
  },
  cookies: { sessionToken: SESSION_COOKIE },
  callbacks: {
    /** Campo por campo: `session` y `user` traen las filas completas, con el
     *  token y la contraseña cifrada. */
    session(params) {
      const { session, user } = params;
      const rows = params as unknown as Rows;

      return {
        expires: session.expires,
        sessionId: rows.session.id,
        activeWorkspaceId: rows.session.activeWorkspaceId,
        user: {
          id: user.id,
          email: user.email,
          name: user.name ?? null,
          isPlatformOwner: isPlatformOwner({ ...user, ...rows.user }),
        },
      };
    },
  },
} satisfies NextAuthConfig;
