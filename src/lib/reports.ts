import type {
  CategoryHistory,
  IncomeHistory,
  TrendPoint,
} from "~/lib/api-types";
import {
  addCivilDays,
  type CivilDate,
  civilDaysBetween,
  civilToday,
  civilToLocal,
} from "~/lib/civil-date";
import type { CycleWindow } from "~/lib/cycles";
import {
  type IncomeTotals,
  NO_CLIENT,
  roundToCents,
  roundTotals,
  sumIncomeTotals,
} from "~/lib/income";

/* ------------------------------------------------------------- tendencia */

/** Promedio de un ciclo normal: sólo cuentan los que ya cerraron, desde el
 *  primero con movimientos. */
function averagePerCycle<T extends { isPartial: boolean }>(
  cycles: readonly T[],
  hasMovements: (cycle: T) => boolean,
  amountOf: (cycle: T) => number,
) {
  const closed = cycles.filter(({ isPartial }) => !isPartial);
  const first = closed.findIndex(hasMovements);
  if (first < 0) return null;

  const counted = closed.slice(first);
  return {
    amount: roundToCents(
      counted.reduce((sum, cycle) => sum + amountOf(cycle), 0) / counted.length,
    ),
    count: counted.length,
  };
}

export const averageSpend = (cycles: readonly TrendPoint[]) =>
  averagePerCycle(
    cycles,
    ({ expenses, income }) => expenses.count > 0 || income.count > 0,
    ({ expenses }) => expenses.total,
  );

export const averageIncome = (cycles: readonly IncomeCycle[]) =>
  averagePerCycle(
    cycles,
    ({ count }) => count > 0,
    ({ net }) => net,
  );

/* -------------------------------------------------------------- ingresos */

export type IncomeCycle = CycleWindow & IncomeTotals & { count: number };

/** Lo cobrado en cada ciclo, de todos o de un solo cliente. */
export const incomeByCycle = (
  history: IncomeHistory,
  clientId: string | null,
): IncomeCycle[] =>
  history.map(({ clients, ...cycle }) => {
    const rows = clients.filter(
      (row) => !clientId || (row.clientId ?? NO_CLIENT) === clientId,
    );
    return {
      ...cycle,
      ...roundTotals(
        sumIncomeTotals(
          rows.map(({ base, iva, isr }) => ({ amount: base, iva, isr })),
        ),
      ),
      count: rows.reduce((sum, { count }) => sum + count, 0),
    };
  });

/* ------------------------------------------------------------ categorías */

/** Contra qué se mide lo gastado en cada categoría. */
export type Benchmark = "limit" | "previous";

type CategorySpend = {
  id: string;
  name: string;
  icon: string;
  color: string;
  budget: number | null;
  total: number;
  count: number;
  previousTotal: number;
};

export type CategoryRow = CategorySpend & {
  /** La cifra de referencia; `null` si la categoría no tiene. */
  reference: number | null;
  /** Gastado menos referencia. */
  difference: number | null;
};

/** Categorías con algo que decir en esa comparación, de mayor a menor gasto. */
export function compareCategories(
  categories: CategorySpend[],
  benchmark: Benchmark,
): CategoryRow[] {
  return categories
    .map((category) => {
      const reference =
        benchmark === "limit" ? category.budget : category.previousTotal;
      return {
        ...category,
        reference,
        difference:
          reference === null ? null : roundToCents(category.total - reference),
      };
    })
    .filter(({ total, reference }) => total > 0 || (reference ?? 0) > 0);
}

const sum = (values: number[]) =>
  roundToCents(values.reduce((total, value) => total + value, 0));

/** Cuánto suman los límites y cómo van contra lo gastado. */
export function summarizeLimits<
  T extends { budget: number | null; spent: number },
>(categories: readonly T[]) {
  const limited = categories.flatMap((category) =>
    category.budget ? [{ ...category, limit: category.budget }] : [],
  );
  const unlimited = categories.filter(({ budget }) => !budget);

  return {
    limited,
    unlimited,
    assigned: sum(limited.map(({ limit }) => limit)),
    over: limited.filter(({ spent, limit }) => spent > limit),
    spent: {
      limited: sum(limited.map(({ spent }) => spent)),
      unlimited: sum(unlimited.map(({ spent }) => spent)),
    },
  };
}

/** Periodos con los que se calcula lo que se suele gastar. */
export const CATEGORY_PERIODS = 6;

/** Lo que se gasta en cada categoría en un ciclo normal. Todas se dividen entre
 *  los mismos ciclos, así que juntas dan el promedio general. */
export function averageByCategory(history: CategoryHistory) {
  const ids = new Set(
    history.flatMap(({ categories }) =>
      categories.map(({ categoryId }) => categoryId),
    ),
  );
  const averages = new Map<string, number>();
  for (const id of ids) {
    const average = averagePerCycle(
      history,
      ({ categories }) => categories.length > 0,
      (cycle) => spentInCycle(cycle, id),
    );
    if (average) averages.set(id, average.amount);
  }
  return averages;
}

export const spentInCycle = (
  { categories }: CategoryHistory[number],
  categoryId: string,
) =>
  categories.find((category) => category.categoryId === categoryId)?.total ?? 0;

/* ---------------------------------------------------------------- por día */

export type SpendDay = {
  on: CivilDate;
  /** Medianoche local, sólo para nombrar el día. */
  date: Date;
  /** Lo que registró una suscripción y lo demás, por separado. */
  recurring: number;
  variable: number;
  isWeekend: boolean;
  isFuture: boolean;
};

export function buildSpendDays(
  rows: { date: Date; amount: number; isRecurring: boolean }[],
  { startsOn, totalDays }: Pick<CycleWindow, "startsOn" | "totalDays">,
  { timeZone, today }: { timeZone: string | null; today: CivilDate },
): SpendDay[] {
  const days = Array.from({ length: totalDays }, (_, index) => {
    const on = addCivilDays(startsOn, index);
    const date = civilToLocal(on);
    return {
      on,
      date,
      recurring: 0,
      variable: 0,
      isWeekend: date.getDay() === 0 || date.getDay() === 6,
      isFuture: on > today,
    };
  });

  for (const { date, amount, isRecurring } of rows) {
    const day = days[civilDaysBetween(startsOn, civilToday(timeZone, date))];
    if (!day) continue;
    const kind = isRecurring ? "recurring" : "variable";
    day[kind] = roundToCents(day[kind] + amount);
  }
  return days;
}

/** Lo que cuenta de cada día según se incluyan o no los cobros recurrentes. */
export const spentOn = (day: SpendDay, hasRecurring: boolean) =>
  hasRecurring ? roundToCents(day.recurring + day.variable) : day.variable;

export function summarizeDays(days: SpendDay[], hasRecurring: boolean) {
  // Un gasto con fecha futura cuenta en el total, no en el ritmo por día.
  const elapsed = days.filter(({ isFuture }) => !isFuture);
  const total = roundToCents(
    days.reduce((sum, day) => sum + spentOn(day, hasRecurring), 0),
  );
  const highest = days.reduce<SpendDay | null>(
    (max, day) =>
      spentOn(day, hasRecurring) > (max ? spentOn(max, hasRecurring) : 0)
        ? day
        : max,
    null,
  );

  return {
    total,
    average: roundToCents(
      elapsed.reduce((sum, day) => sum + spentOn(day, hasRecurring), 0) /
        Math.max(elapsed.length, 1),
    ),
    highest,
    quietDays: elapsed.filter((day) => spentOn(day, hasRecurring) === 0).length,
  };
}
