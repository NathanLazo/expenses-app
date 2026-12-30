import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";

import { env } from "~/env";
import { DomainError } from "~/server/api/contract";

const VERSION = "v1";

function encryptionKey() {
  if (!env.AUTH_SECRET) {
    throw new DomainError("NOT_CONFIGURED", "Falta AUTH_SECRET");
  }
  // Se deriva una llave propia en vez de usar el secreto directo: el mismo
  // secreto firma las cookies de sesión y no conviene compartir material.
  return Buffer.from(
    hkdfSync("sha256", env.AUTH_SECRET, "", "zen:calendar-refresh-token", 32),
  );
}

/**
 * Cifra el token que da acceso continuo al calendario. `context` (el id de la
 * persona) queda autenticado junto con el texto: copiar el valor a la fila de
 * otra persona no se puede descifrar.
 */
export function encryptToken(token: string, context: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(Buffer.from(context));
  const data = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);

  return [VERSION, iv, cipher.getAuthTag(), data]
    .map((part) =>
      typeof part === "string" ? part : part.toString("base64url"),
    )
    .join(".");
}

export function decryptToken(value: string, context: string) {
  const [version, iv, tag, data] = value.split(".");
  if (version !== VERSION || !iv || !tag || !data) {
    throw new Error("Token de calendario con formato desconocido");
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    encryptionKey(),
    Buffer.from(iv, "base64url"),
  );
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));

  return Buffer.concat([
    decipher.update(Buffer.from(data, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}
