import type { Prisma, PrismaClient, RecurringStatus } from "@prisma/client";

import {
  type CivilDate,
  addCivilDays,
  civilDate,
  civilParts,
  civilToUtc,
  civilToday,
  utcToCivil,
} from "~/lib/civil-date";
import {
  type RecurrenceRule,
  type RecurrenceUnit,
  occurrenceOnOrAfter,
  occurrencesBetween,
  yearlyAmount,
} from "~/lib/recurring";
import { cleanText } from "~/lib/text";
import { DomainError, notFound } from "~/server/api/contract";
import { requireCategory } from "~/server/ledger/access";
import type { Viewer } from "~/server/workspace/viewer";

/** Cuánto hacia atrás se puede fechar el primer cobro. Cada cobro pasado se
 *  registra como gasto, así que sin tope un error de año crearía cientos. */
export const MAX_BACKFILL_DAYS = 366;
const MAX_AHEAD_DAYS = 366 * 5;

const recurringSelect = (userId: string) =>
  ({
    id: true,
    name: true,
    amount: true,
    iva: true,
    notes: true,
    unit: true,
    every: true,
    anchorOn: true,
    nextOn: true,
    status: true,
    createdAt: true,
    category: { select: { id: true, name: true, icon: true, color: true } },
    createdBy: { select: { id: true, name: true, image: true } },
    // Sólo el recordatorio de quien mira: cada persona tiene los suyos.
    reminders: {
      where: { userId },
      select: { daysBefore: true, byEmail: true, syncStatus: true },
    },
  }) satisfies Prisma.RecurringExpenseSelect;

type RecurringRow = Prisma.RecurringExpenseGetPayload<{
  select: ReturnType<typeof recurringSelect>;
}>;

type RecentCharge = { on: CivilDate; amount: number };

function toDto(
  row: RecurringRow,
  charged?: { count: number; total: number },
  recentCharges: RecentCharge[] = [],
) {
  const { reminders, ...rest } = row;
  const amount = row.amount.toNumber();

  return {
    ...rest,
    amount,
    iva: row.iva?.toNumber() ?? null,
    anchorOn: utcToCivil(row.anchorOn),
    nextOn: utcToCivil(row.nextOn),
    yearlyAmount: yearlyAmount(amount, row),
    /** Lo que ya se registró como gasto por esta suscripción. */
    charged: charged ?? { count: 0, total: 0 },
    /** Los del mes en curso, tal como quedaron registrados. */
    recentCharges,
    reminder: reminders[0] ?? null,
  };
}

export type RecurringItem = ReturnType<typeof toDto>;

export async function listRecurring(
  db: PrismaClient,
  viewer: Viewer,
): Promise<RecurringItem[]> {
  const { workspaceId, userId } = viewer;

  const { year, month } = civilParts(civilToday(viewer.timeZone));

  const [rows, charges, recent] = await Promise.all([
    db.recurringExpense.findMany({
      where: { workspaceId },
      select: recurringSelect(userId),
      orderBy: [{ nextOn: "asc" }, { name: "asc" }],
    }),
    db.expense.groupBy({
      by: ["recurringId"],
      where: { workspaceId, recurringId: { not: null } },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    db.expense.findMany({
      where: {
        workspaceId,
        recurringId: { not: null },
        chargeOn: { gte: civilToUtc(civilDate(year, month, 1)) },
      },
      select: { recurringId: true, chargeOn: true, amount: true },
      orderBy: { chargeOn: "asc" },
    }),
  ]);

  const chargedBy = new Map(
    charges.map((group) => [
      group.recurringId,
      { count: group._count._all, total: group._sum.amount ?? 0 },
    ]),
  );

  const recentBy = new Map<string, RecentCharge[]>();
  for (const { recurringId, chargeOn, amount } of recent) {
    if (!recurringId || !chargeOn) continue;
    const list = recentBy.get(recurringId) ?? [];
    list.push({ on: utcToCivil(chargeOn), amount });
    recentBy.set(recurringId, list);
  }

  return rows.map((row) =>
    toDto(row, chargedBy.get(row.id), recentBy.get(row.id)),
  );
}

/**
 * Cobros que todavía no llegan pero caen antes de `before`. No están en la tabla
 * de gastos: se calculan de la regla, y se vuelven gasto cuando llega su fecha.
 */
export async function listUpcomingCharges(
  db: PrismaClient,
  viewer: Pick<Viewer, "workspaceId" | "timeZone">,
  before: Date,
) {
  const limit = civilToday(viewer.timeZone, before);

  const rows = await db.recurringExpense.findMany({
    where: {
      workspaceId: viewer.workspaceId,
      status: "ACTIVE",
      nextOn: { lt: civilToUtc(limit) },
    },
    select: {
      id: true,
      name: true,
      amount: true,
      unit: true,
      every: true,
      anchorOn: true,
      nextOn: true,
      category: { select: { id: true, name: true, icon: true, color: true } },
    },
  });

  return rows
    .flatMap((row) =>
      occurrencesBetween(
        {
          unit: row.unit,
          every: row.every,
          anchorOn: utcToCivil(row.anchorOn),
        },
        utcToCivil(row.nextOn),
        limit,
      ).map((chargeOn) => ({
        recurringId: row.id,
        name: row.name,
        amount: row.amount.toNumber(),
        category: row.category,
        chargeOn,
      })),
    )
    .sort((a, b) => a.chargeOn.localeCompare(b.chargeOn));
}

export type UpcomingCharge = Awaited<
  ReturnType<typeof listUpcomingCharges>
>[number];

export interface RecurringInput {
  name: string;
  amount: number;
  iva?: number | null;
  categoryId: string;
  unit: RecurrenceUnit;
  every: number;
  notes?: string | null;
}

/** El IVA viene dentro del monto, así que no puede ser mayor. */
function assertIva(amount: number, iva: number | null | undefined) {
  if (iva && iva >= amount) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "El IVA va incluido en el monto, no puede ser mayor",
    );
  }
}

const toData = (input: RecurringInput) => ({
  name: input.name.trim(),
  amount: input.amount,
  iva: input.iva ?? null,
  categoryId: input.categoryId,
  unit: input.unit,
  every: input.every,
  notes: cleanText(input.notes),
});

export async function createRecurring(
  db: PrismaClient,
  viewer: Viewer,
  input: RecurringInput & { firstOn: CivilDate },
) {
  const today = civilToday(viewer.timeZone);
  if (
    input.firstOn < addCivilDays(today, -MAX_BACKFILL_DAYS) ||
    input.firstOn > addCivilDays(today, MAX_AHEAD_DAYS)
  ) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "El primer cobro puede ser de hace un año como máximo",
    );
  }
  assertIva(input.amount, input.iva);
  await requireCategory(db, viewer.workspaceId, input.categoryId);

  const row = await db.recurringExpense.create({
    data: {
      ...toData(input),
      workspaceId: viewer.workspaceId,
      createdById: viewer.userId,
      anchorOn: civilToUtc(input.firstOn),
      nextOn: civilToUtc(input.firstOn),
    },
    select: recurringSelect(viewer.userId),
  });

  return toDto(row);
}

async function requireRecurring(db: PrismaClient, viewer: Viewer, id: string) {
  const row = await db.recurringExpense.findFirst({
    where: { id, workspaceId: viewer.workspaceId },
    select: { unit: true, every: true, anchorOn: true, nextOn: true },
  });
  if (!row) throw notFound("Esa suscripción ya no existe");

  return {
    nextOn: utcToCivil(row.nextOn),
    rule: {
      unit: row.unit,
      every: row.every,
      anchorOn: utcToCivil(row.anchorOn),
    } satisfies RecurrenceRule,
  };
}

/**
 * Editar sólo afecta los cobros que faltan; los gastos ya registrados se quedan
 * como se pagaron.
 *
 * Si cambia la fecha o la frecuencia, el próximo cobro pasa a ser la nueva ancla.
 * Si no, el ancla se respeta: un cargo del día 31 que en febrero toca el 28 debe
 * volver al 31 en marzo aunque alguien le haya corregido el monto en medio.
 */
export async function updateRecurring(
  db: PrismaClient,
  viewer: Viewer,
  input: RecurringInput & { id: string; nextOn: CivilDate },
) {
  const { workspaceId, userId } = viewer;
  const current = await requireRecurring(db, viewer, input.id);

  const isRescheduled =
    input.nextOn !== current.nextOn ||
    input.unit !== current.rule.unit ||
    input.every !== current.rule.every;

  if (isRescheduled) {
    const today = civilToday(viewer.timeZone);
    if (
      input.nextOn < today ||
      input.nextOn > addCivilDays(today, MAX_AHEAD_DAYS)
    ) {
      throw new DomainError(
        "VALIDATION_ERROR",
        "El próximo cobro no puede quedar en el pasado",
      );
    }
  }
  assertIva(input.amount, input.iva);
  await requireCategory(db, workspaceId, input.categoryId);

  const nextOn = civilToUtc(input.nextOn);
  const row = await db.recurringExpense.update({
    where: { id: input.id, workspaceId },
    data: {
      ...toData(input),
      ...(isRescheduled ? { anchorOn: nextOn, nextOn } : {}),
    },
    select: recurringSelect(userId),
  });

  return toDto(row);
}

/**
 * Al reactivar, el próximo cobro es el primero de hoy en adelante: los que
 * habrían caído durante la pausa no se cobraron, así que no se registran.
 */
export async function setRecurringStatus(
  db: PrismaClient,
  viewer: Viewer,
  input: { id: string; status: RecurringStatus },
) {
  const { rule, nextOn } = await requireRecurring(db, viewer, input.id);
  const today = civilToday(viewer.timeZone);

  const row = await db.recurringExpense.update({
    where: { id: input.id, workspaceId: viewer.workspaceId },
    data: {
      status: input.status,
      ...(input.status === "ACTIVE" && nextOn < today
        ? { nextOn: civilToUtc(occurrenceOnOrAfter(rule, today)) }
        : {}),
    },
    select: recurringSelect(viewer.userId),
  });

  return toDto(row);
}

/** Los gastos que generó se conservan. Devuelve los recordatorios que tenía para
 *  poder quitar sus eventos de los calendarios. */
export async function deleteRecurring(
  db: PrismaClient,
  viewer: Viewer,
  id: string,
) {
  const reminders = await db.recurringReminder.findMany({
    where: { recurring: { id, workspaceId: viewer.workspaceId } },
    select: { id: true, userId: true },
  });
  const { name } = await db.recurringExpense.delete({
    where: { id, workspaceId: viewer.workspaceId },
    select: { name: true },
  });

  return { id, name, reminders };
}

export async function setReminder(
  db: PrismaClient,
  viewer: Viewer,
  input: { id: string; daysBefore: number[]; byEmail: boolean },
) {
  await requireRecurring(db, viewer, input.id);

  const data = {
    daysBefore: [...new Set(input.daysBefore)].sort((a, b) => a - b),
    byEmail: input.byEmail,
    syncStatus: "PENDING" as const,
  };

  return db.recurringReminder.upsert({
    where: {
      recurringId_userId: { recurringId: input.id, userId: viewer.userId },
    },
    create: { recurringId: input.id, userId: viewer.userId, ...data },
    update: data,
    select: { id: true, userId: true },
  });
}

export async function removeReminder(
  db: PrismaClient,
  viewer: Viewer,
  recurringId: string,
) {
  const where = {
    userId: viewer.userId,
    recurring: { id: recurringId, workspaceId: viewer.workspaceId },
  };
  const reminders = await db.recurringReminder.findMany({
    where,
    select: { id: true, userId: true },
  });
  await db.recurringReminder.deleteMany({ where });
  return reminders;
}
