import "server-only";

import { randomUUID } from "node:crypto";

import argon2 from "argon2";

/** Mínimos que recomienda OWASP para argon2id. */
const OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

/** La misma letra acentuada se puede escribir con bytes distintos según el
 *  teclado. */
const normalize = (password: string) => password.normalize("NFKC");

export const hashPassword = (password: string) =>
  argon2.hash(normalize(password), OPTIONS);

let decoy: Promise<string> | undefined;

/**
 * Sin hash compara contra uno de relleno y responde que no: contestar antes
 * diría qué correos tienen cuenta.
 */
export async function verifyPassword(
  hash: string | null | undefined,
  password: string,
) {
  const target = hash?.length
    ? hash
    : await (decoy ??= hashPassword(randomUUID()));
  const matches = await argon2.verify(target, normalize(password));
  return matches && target === hash;
}
