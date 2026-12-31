import "server-only";

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

import { deriveKey } from "~/server/derived-key";

const VERSION = "v1";

const encryptionKey = () => deriveKey("zen:calendar-refresh-token");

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
