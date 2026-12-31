import type { PrismaClient } from "@prisma/client";

import {
  civilToNoonUtc,
  civilToUtc,
  civilToday,
  utcToCivil,
} from "~/lib/civil-date";
import { occurrenceAfter } from "~/lib/recurring";
import type { Viewer } from "~/server/workspace/viewer";

/** Cobros atrasados que se registran por petición. Si hay más, la siguiente
 *  lectura continúa donde se quedó. */
const MAX_CHARGES_PER_RUN = 120;

/**
 * Registra como gasto los cobros de suscripciones cuya fecha ya llegó.
 *
 * Corre al leer los movimientos en vez de en un cron: el resultado es el mismo
 * para quien abre la app, y no hay una tarea programada que se pueda caer sin
 * que nadie se entere.
 *
 * Cada cobro se reclama avanzando `nextOn` con el valor anterior en el `where`,
 * dentro de la misma transacción que crea el gasto. Si dos peticiones llegan a
 * la vez, la segunda espera a la primera, no encuentra el valor que leyó y no
 * hace nada: nunca hay un cobro doble ni uno reclamado sin su gasto.
 */
export async function materializeDueCharges(
  db: PrismaClient,
  viewer: Pick<Viewer, "workspaceId" | "timeZone" | "access">,
) {
  // En sólo lectura no se registra nada; al reactivar el plan se pone al día.
  if (!viewer.access.canWrite) return;

  const today = civilToday(viewer.timeZone);

  const due = await db.recurringExpense.findMany({
    where: {
      workspaceId: viewer.workspaceId,
      status: "ACTIVE",
      nextOn: { lte: civilToUtc(today) },
    },
    orderBy: { nextOn: "asc" },
    select: {
      id: true,
      name: true,
      amount: true,
      iva: true,
      categoryId: true,
      createdById: true,
      unit: true,
      every: true,
      anchorOn: true,
      nextOn: true,
    },
  });

  let remaining = MAX_CHARGES_PER_RUN;

  for (const item of due) {
    const rule = {
      unit: item.unit,
      every: item.every,
      anchorOn: utcToCivil(item.anchorOn),
    };
    let chargeOn = utcToCivil(item.nextOn);

    while (chargeOn <= today && remaining > 0) {
      const current = chargeOn;
      const next = occurrenceAfter(rule, current);

      const claimed = await db.$transaction(async (tx) => {
        const { count } = await tx.recurringExpense.updateMany({
          where: {
            id: item.id,
            workspaceId: viewer.workspaceId,
            status: "ACTIVE",
            nextOn: civilToUtc(current),
          },
          data: { nextOn: civilToUtc(next) },
        });
        if (count === 0) return false;

        await tx.expense.create({
          data: {
            workspaceId: viewer.workspaceId,
            amount: item.amount.toNumber(),
            iva: item.iva?.toNumber() ?? null,
            description: item.name,
            date: civilToNoonUtc(current),
            categoryId: item.categoryId,
            createdById: item.createdById,
            recurringId: item.id,
            chargeOn: civilToUtc(current),
          },
        });
        return true;
      });

      // Otra petición va adelante con esta suscripción: que la termine ella.
      if (!claimed) break;

      remaining -= 1;
      chargeOn = next;
    }

    if (remaining === 0) break;
  }
}
