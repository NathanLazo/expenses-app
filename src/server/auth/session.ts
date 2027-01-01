import "server-only";

import { randomBytes } from "node:crypto";

import type { PrismaClient } from "@prisma/client";
import { cookies } from "next/headers";

import { DomainError } from "~/server/api/contract";
import { getAppUrl } from "~/server/app-url";
import { DAY } from "~/server/counters";

/** A los 30 días se vuelve a pedir la contraseña, se use o no la app. */
export const SESSION_DAYS = 30;

const isSecure = getAppUrl().startsWith("https:");

/** La escribe `openSession` y la lee Auth.js. `__Host-` impide que otro
 *  subdominio la pise. */
export const SESSION_COOKIE = {
  name: isSecure ? "__Host-zen.session" : "zen.session",
  options: { httpOnly: true, sameSite: "lax", path: "/", secure: isSecure },
} as const;

/** La cuenta que ya comprobó quién es, con la contraseña que usó. */
export type ProvenAccount = { id: string; passwordHash: string };

/** Abre la sesión en este dispositivo. */
export async function openSession(
  db: PrismaClient,
  { id: userId, passwordHash }: ProvenAccount,
) {
  const sessionToken = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * DAY);

  await db.$transaction(async (tx) => {
    // Aparta la cuenta y confirma que la contraseña sigue siendo ésa. Si la
    // cambian justo ahora, esta sesión no debe sobrevivir al cambio.
    const { count } = await tx.user.updateMany({
      where: { id: userId, passwordHash },
      data: { updatedAt: new Date() },
    });
    if (count === 0) {
      throw new DomainError("UNAUTHORIZED", "La contraseña acaba de cambiar");
    }

    await tx.session.deleteMany({
      where: { userId, expires: { lt: new Date() } },
    });
    await tx.session.create({
      data: { sessionToken, userId, expires },
      select: { id: true },
    });
  });
  (await cookies()).set(SESSION_COOKIE.name, sessionToken, {
    ...SESSION_COOKIE.options,
    expires,
  });
}
