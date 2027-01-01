import "server-only";

import { createHmac } from "node:crypto";

import type { PrismaClient } from "@prisma/client";

import { HOUR } from "~/server/counters";
import { deriveKey } from "~/server/derived-key";
import { isSameSecret } from "./secret";

type Account = { id: string; passwordHash: string | null };

/** La contraseña actual entra en la firma: al cambiarla, el enlace deja de
 *  servir sin tener que guardarlo en ningún lado. */
const sign = ({ id, passwordHash }: Account, expires: string) =>
  createHmac("sha256", deriveKey("password-reset"))
    .update(`${id}.${expires}.${passwordHash ?? ""}`)
    .digest("base64url");

export function createResetToken(account: Account) {
  const expires = String(Date.now() + HOUR);
  return `${account.id}.${expires}.${sign(account, expires)}`;
}

/** La cuenta que puede cambiar su contraseña con este enlace, o `null`. */
export async function readResetToken(db: PrismaClient, token: string) {
  const [id, expires, signature] = token.split(".");
  if (!id || !expires || !signature || !(Number(expires) > Date.now())) {
    return null;
  }

  const account = await db.user.findUnique({
    where: { id },
    select: { id: true, email: true, passwordHash: true },
  });
  return account && isSameSecret(signature, sign(account, expires))
    ? account
    : null;
}
