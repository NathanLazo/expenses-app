import { type CivilDate, civilToday } from "~/lib/civil-date";
import { roundToCents } from "~/lib/income";

/** Junta los movimientos por día, en la zona del espacio y sin cambiar el orden
 *  en que llegan. */
export function groupByDay<T extends { date: Date; amount: number }>(
  rows: readonly T[],
  timeZone: string | null,
  amountOf: (row: T) => number = (row) => row.amount,
) {
  const groups = new Map<CivilDate, T[]>();
  for (const row of rows) {
    const day = civilToday(timeZone, row.date);
    const group = groups.get(day);
    if (group) group.push(row);
    else groups.set(day, [row]);
  }

  return Array.from(groups, ([day, items]) => ({
    day,
    rows: items,
    total: roundToCents(items.reduce((sum, row) => sum + amountOf(row), 0)),
  }));
}
