import "server-only";

import { createHash } from "node:crypto";

import type { PrismaClient } from "@prisma/client";

import { afterResponse } from "~/server/after-response";

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** Un correo o una IP no se guardan tal cual: para contar basta su huella. */
export const fingerprint = (value: string) =>
  createHash("sha256").update(value).digest("hex").slice(0, 32);

/**
 * Suma uno y devuelve cuántos van. Suma y lee en la misma operación, así que dos
 * peticiones simultáneas no pueden pasar con el mismo cupo.
 */
export async function countUse(db: PrismaClient, key: string, expiresAt: Date) {
  const { count } = await db.counter.upsert({
    where: { key },
    create: { key, count: 1, expiresAt },
    update: { count: { increment: 1 } },
    select: { count: true },
  });

  // Cada contador nuevo se lleva a los que ya caducaron: no hace falta una tarea
  // programada para que la tabla no crezca.
  if (count === 1) {
    afterResponse("counters", () =>
      db.counter.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
    );
  }
  return count;
}

/** Gasta un uso del cupo de la ventana actual y dice si todavía cabía. */
export async function hasRoom(
  db: PrismaClient,
  { key, limit, window }: { key: string; limit: number; window: number },
) {
  const start = Math.floor(Date.now() / window) * window;
  const count = await countUse(db, `${key}:${start}`, new Date(start + window));
  return count <= limit;
}
