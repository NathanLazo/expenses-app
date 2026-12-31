import type { TrendPoint } from "~/lib/api-types";
import {
  addCivilDays,
  type CivilDate,
  civilDaysBetween,
  civilToday,
  civilToLocal,
} from "~/lib/civil-date";
import type { CycleWindow } from "~/lib/cycles";
import { roundToCents } from "~/lib/income";

/* ------------------------------------------------------------- tendencia */

/** Cuánto se gasta en un ciclo normal: sólo cuentan los que ya cerraron, desde
 *  el primero con movimientos. */
export function averageSpend(cycles: TrendPoint[]) {
  const closed = cycles.filter(({ isPartial }) => !isPartial);
  const first = closed.findIndex(
    ({ expenses, income }) => expenses.count > 0 || income.count > 0,
  );
  if (first < 0) return null;

  const counted = closed.slice(first);
  return {
    amount: roundToCents(
      counted.reduce((sum, { expenses }) => sum + expenses.total, 0) /
        counted.length,
    ),
    count: counted.length,
  };
}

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
