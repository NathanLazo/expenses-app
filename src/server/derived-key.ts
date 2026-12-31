import "server-only";

import { hkdfSync } from "node:crypto";

import { env } from "~/env";
import { DomainError } from "~/server/api/contract";

/** Llave propia para cada uso: así una filtrada no sirve para lo demás. */
export function deriveKey(purpose: string) {
  if (!env.AUTH_SECRET) {
    throw new DomainError("NOT_CONFIGURED", "Falta AUTH_SECRET");
  }
  return Buffer.from(hkdfSync("sha256", env.AUTH_SECRET, "", purpose, 32));
}
