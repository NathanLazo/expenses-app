import "server-only";

import type { PrismaClient } from "@prisma/client";

import { civilToUtc, civilToday } from "~/lib/civil-date";
import { AI_TURNS_PER_DAY } from "~/lib/plan";
import type { Viewer } from "~/server/workspace/viewer";

/**
 * Cuenta una respuesta del asistente y dice si cabe en el día. Suma y lee en la
 * misma operación, así que dos mensajes simultáneos no pueden pasar con el
 * mismo cupo.
 */
export async function takeTurn(
  db: PrismaClient,
  { workspaceId, timeZone }: Pick<Viewer, "workspaceId" | "timeZone">,
) {
  const day = civilToUtc(civilToday(timeZone));
  const { messages } = await db.aiUsage.upsert({
    where: { workspaceId_day: { workspaceId, day } },
    create: { workspaceId, day, messages: 1 },
    update: { messages: { increment: 1 } },
    select: { messages: true },
  });
  return messages <= AI_TURNS_PER_DAY;
}
