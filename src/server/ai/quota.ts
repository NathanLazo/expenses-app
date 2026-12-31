import "server-only";

import type { PrismaClient } from "@prisma/client";

import { civilToday } from "~/lib/civil-date";
import { AI_TURNS_PER_DAY } from "~/lib/plan";
import { countUse, DAY } from "~/server/counters";
import type { Viewer } from "~/server/workspace/viewer";

type Quota = Pick<Viewer, "workspaceId" | "ownerId" | "timeZone" | "access">;

/**
 * A quién se le cuenta. El plan es por espacio, así que pagado cada uno tiene su
 * cupo. Sin plan es uno solo por cuenta dueña: si no, crear otro espacio daría
 * respuestas nuevas.
 *
 * El día es el del espacio, para que se renueve a su medianoche. Cambiar de zona
 * horaria sólo adelanta el cupo de mañana.
 */
function quotaKey({ workspaceId, ownerId, timeZone, access }: Quota) {
  const hasOwnPlan =
    access.reason === "SUBSCRIBED" || access.reason === "EXEMPT";
  const holder = hasOwnPlan ? `workspace:${workspaceId}` : `user:${ownerId}`;
  return `ai:${holder}:${civilToday(timeZone)}`;
}

/** Una propuesta hecha dentro del límite se puede confirmar aunque su respuesta
 *  ya no quepa. Acotado, para que no sirva de atajo. */
const CONFIRMATION_MARGIN = 20;

/** Cuenta una respuesta del asistente y dice si cabe en el día. */
export async function takeTurn(
  db: PrismaClient,
  viewer: Quota,
  { isConfirmation = false } = {},
) {
  const count = await countUse(
    db,
    quotaKey(viewer),
    new Date(Date.now() + 3 * DAY),
  );
  return count <= AI_TURNS_PER_DAY + (isConfirmation ? CONFIRMATION_MARGIN : 0);
}

/** Respuestas de hoy. Los intentos rechazados también se cuentan, pero no se
 *  enseña más que el tope. */
export async function turnsToday(db: PrismaClient, viewer: Quota) {
  const usage = await db.counter.findUnique({
    where: { key: quotaKey(viewer) },
    select: { count: true },
  });
  return Math.min(usage?.count ?? 0, AI_TURNS_PER_DAY);
}

/**
 * ¿Es la primera vez que corre esta acción confirmada? Mandar otra vez la misma
 * confirmación no la repite. La conversación no se guarda, así que un mes de
 * memoria sobra.
 */
export const claimCall = async (
  db: PrismaClient,
  workspaceId: string,
  toolCallId: string,
) =>
  (await countUse(
    db,
    `call:${workspaceId}:${toolCallId}`,
    new Date(Date.now() + 30 * DAY),
  )) === 1;
