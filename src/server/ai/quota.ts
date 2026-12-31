import "server-only";

import type { PrismaClient } from "@prisma/client";

import { civilToUtc, civilToday } from "~/lib/civil-date";
import { AI_TURNS_PER_DAY } from "~/lib/plan";
import type { Viewer } from "~/server/workspace/viewer";

type Quota = Pick<Viewer, "workspaceId" | "timeZone">;

const quotaDay = ({ workspaceId, timeZone }: Quota) => ({
  workspaceId,
  day: civilToUtc(civilToday(timeZone)),
});

/** Una propuesta hecha dentro del límite se puede confirmar aunque su respuesta
 *  ya no quepa. Acotado, para que no sirva de atajo. */
const CONFIRMATION_MARGIN = 20;

/**
 * Cuenta una respuesta del asistente y dice si cabe en el día. Suma y lee en la
 * misma operación, así que dos mensajes simultáneos no pueden pasar con el
 * mismo cupo.
 */
export async function takeTurn(
  db: PrismaClient,
  viewer: Quota,
  { isConfirmation = false } = {},
) {
  const today = quotaDay(viewer);
  const { messages } = await db.aiUsage.upsert({
    where: { workspaceId_day: today },
    create: { ...today, messages: 1 },
    update: { messages: { increment: 1 } },
    select: { messages: true },
  });
  return (
    messages <= AI_TURNS_PER_DAY + (isConfirmation ? CONFIRMATION_MARGIN : 0)
  );
}

/** Respuestas de hoy. Los intentos rechazados también se cuentan, pero no se
 *  enseña más que el tope. */
export async function turnsToday(db: PrismaClient, viewer: Quota) {
  const usage = await db.aiUsage.findUnique({
    where: { workspaceId_day: quotaDay(viewer) },
    select: { messages: true },
  });
  return Math.min(usage?.messages ?? 0, AI_TURNS_PER_DAY);
}
