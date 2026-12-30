import {
  addCivilDays,
  type CivilDate,
  civilDaysBetween,
  civilToday,
  civilToLocal,
} from "~/lib/civil-date";
import type { CycleWindow } from "~/lib/cycles";
import { roundToCents } from "~/lib/income";

type Movement = { date: Date; amount: number };

export type PaceDay = {
  on: CivilDate;
  /** Mediodía local, sólo para colocar el punto en el eje. */
  date: Date;
  /** Gastado hasta ese día. `null` si todavía no llega. */
  actual: number | null;
  /** Lo gastado más los cobros que faltan, de hoy en adelante. */
  expected: number | null;
  /** Gastado en el periodo anterior a la misma altura. */
  previous: number;
};

/** Acumulado al cierre de cada día del ciclo. */
function runningTotals(
  rows: Movement[],
  { startsOn, totalDays }: Pick<CycleWindow, "startsOn" | "totalDays">,
  timeZone: string | null,
) {
  const perDay = new Array<number>(totalDays).fill(0);
  for (const row of rows) {
    const index = civilDaysBetween(startsOn, civilToday(timeZone, row.date));
    if (index in perDay) perDay[index] = (perDay[index] ?? 0) + row.amount;
  }

  let total = 0;
  return perDay.map((amount) => {
    total += amount;
    return roundToCents(total);
  });
}

export function buildSpendPace({
  cycle,
  previous,
  timeZone,
  daily,
  previousDaily,
  upcoming,
}: {
  cycle: CycleWindow;
  previous: CycleWindow;
  timeZone: string | null;
  daily: Movement[];
  previousDaily: Movement[];
  upcoming: { chargeOn: CivilDate; amount: number }[];
}): PaceDay[] {
  const actual = runningTotals(daily, cycle, timeZone);
  const before = runningTotals(previousDaily, previous, timeZone);

  const lastDay = cycle.totalDays - 1;
  const today = cycle.isPartial ? cycle.daysElapsed : lastDay;
  const spent = actual[today] ?? 0;
  const hasPending = cycle.isPartial && upcoming.length > 0;

  return actual.map((total, index) => {
    const on = addCivilDays(cycle.startsOn, index);
    const date = civilToLocal(on);
    date.setHours(12);

    const pending = upcoming.reduce(
      (sum, charge) => (charge.chargeOn <= on ? sum + charge.amount : sum),
      0,
    );

    return {
      on,
      date,
      actual: index <= today ? total : null,
      expected:
        hasPending && index >= today ? roundToCents(spent + pending) : null,
      // Los meses no miden lo mismo. El último día se compara contra el total
      // del periodo anterior, tenga los días que tenga.
      previous:
        before[index === lastDay ? before.length - 1 : index] ??
        before.at(-1) ??
        0,
    };
  });
}

/** "12% menos", "3% más" o "Lo mismo". `null` si no hay contra qué comparar. */
export function describeChange(current: number, previous: number) {
  if (previous <= 0) return null;

  const percent = Math.round(((current - previous) / previous) * 100);
  if (percent === 0) return { direction: "flat", text: "Lo mismo" } as const;

  const size = Math.abs(percent);
  const amount = size > 999 ? "Más de 10 veces" : `${size}%`;
  return percent > 0
    ? ({ direction: "up", text: `${amount} más` } as const)
    : ({ direction: "down", text: `${amount} menos` } as const);
}
