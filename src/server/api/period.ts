import type { PrismaClient } from "@prisma/client";
import { z } from "zod";

import { currentCycle } from "~/lib/cycles";
import { normalizeCycleStartDay } from "~/lib/format";
import type { Viewer } from "~/server/workspace/viewer";

/**
 * Las consultas se filtran por un rango explícito en vez de por mes calendario,
 * para que respeten el día de corte configurado en el espacio.
 */
export const periodInput = z.object({
  from: z.date().optional(),
  to: z.date().optional(),
});

export type PeriodInput = z.infer<typeof periodInput>;

/**
 * Si el cliente no manda rango, se usa el ciclo vigente según la configuración
 * del espacio (y el mes calendario si todavía no hay configuración).
 */
export async function resolvePeriod(
  db: PrismaClient,
  viewer: Pick<Viewer, "workspaceId" | "timeZone">,
  input: PeriodInput,
): Promise<{ from: Date; to: Date }> {
  if (input.from && input.to) {
    return { from: input.from, to: input.to };
  }

  const cycle = currentCycle(
    await getCycleStartDay(db, viewer.workspaceId),
    viewer,
  );
  return { from: input.from ?? cycle.from, to: input.to ?? cycle.to };
}

/**
 * Único punto que lee el día de corte de la base.
 *
 * Está separado de `resolvePeriod` porque su contrato (`{from, to}`) tira justo
 * el dato que hace falta para generar una serie de varios ciclos. Quien necesite
 * N rangos lee el corte una vez con esto y los deriva en memoria, en vez de
 * llamar a `resolvePeriod` en bucle y pagar N lecturas de configuración.
 */
export async function getCycleStartDay(
  db: PrismaClient,
  workspaceId: string,
): Promise<number> {
  const settings = await db.appSettings.findUnique({
    where: { workspaceId },
    select: { cycleStartDay: true },
  });

  return normalizeCycleStartDay(settings?.cycleStartDay ?? 1);
}
