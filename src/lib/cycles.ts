import {
  type CivilDate,
  civilDate,
  civilDayStart,
  civilDaysBetween,
  civilParts,
  civilToLocal,
  civilToday,
} from "~/lib/civil-date";
import { formatPeriodLabel, normalizeCycleStartDay } from "~/lib/format";

/** Un ciclo de presupuesto: arranca en el día de corte, no el día 1. */
export type CycleWindow = {
  /** Mes y año en los que arranca. */
  month: number;
  year: number;
  /** Primer día del ciclo y primer día del siguiente. */
  startsOn: CivilDate;
  endsOn: CivilDate;
  /** Los mismos límites como instantes: `[from, to)`. */
  from: Date;
  to: Date;
  label: string;
  totalDays: number;
  daysElapsed: number;
  /**
   * El ciclo todavía no cierra. Sin esta marca, la última barra de una gráfica
   * de tendencia parece un desplome cuando en realidad es medio ciclo.
   */
  isPartial: boolean;
};

type CycleOptions = {
  /** Zona del espacio de trabajo. Sin ella, la de la máquina. */
  timeZone: string | null;
  now?: Date;
  /** Hoy, si quien llama ya lo sabe. */
  today?: CivilDate;
};

/** Mes en el que arrancó el ciclo que contiene ese día. Antes del corte, el
 *  ciclo vigente empezó el mes anterior. */
function anchorOf(day: CivilDate, startDay: number) {
  const parts = civilParts(day);
  return {
    year: parts.year,
    month: parts.month - (parts.day < startDay ? 1 : 0),
  };
}

/** Los `count` ciclos que terminan en el ancla (por defecto, el vigente), del
 *  más viejo al más nuevo. */
export function buildCycleSeries(
  cycleStartDay: number,
  {
    count,
    anchor,
    timeZone,
    now = new Date(),
    today = civilToday(timeZone, now),
  }: CycleOptions & {
    count: number;
    anchor?: { month: number; year: number };
  },
): CycleWindow[] {
  const startDay = normalizeCycleStartDay(cycleStartDay);
  const { month, year } = anchor ?? anchorOf(today, startDay);

  return Array.from({ length: count }, (_, index) => {
    // `civilDate` normaliza los meses fuera de rango, así que cruzar enero no
    // necesita aritmética propia.
    const offset = month - (count - 1 - index);
    const startsOn = civilDate(year, offset, startDay);
    const endsOn = civilDate(year, offset + 1, startDay);
    const start = civilParts(startsOn);
    const totalDays = civilDaysBetween(startsOn, endsOn);
    const elapsed = civilDaysBetween(startsOn, today);

    return {
      month: start.month,
      year: start.year,
      startsOn,
      endsOn,
      from: civilDayStart(startsOn, timeZone),
      to: civilDayStart(endsOn, timeZone),
      label: formatPeriodLabel(
        startDay,
        civilToLocal(startsOn),
        civilToLocal(endsOn),
      ),
      totalDays,
      daysElapsed: Math.min(Math.max(elapsed, 0), totalDays),
      isPartial: startsOn <= today && today < endsOn,
    };
  });
}

/** Ciclo vigente. */
export function currentCycle(cycleStartDay: number, options: CycleOptions) {
  const [cycle] = buildCycleSeries(cycleStartDay, { ...options, count: 1 });
  if (!cycle) throw new Error("No se pudo calcular el ciclo vigente");
  return cycle;
}

type PeriodKey = { month: number; year: number };

/**
 * En qué ciclo termina una serie de `count`. Se queda en el vigente aunque se
 * elija otro, para que la gráfica no se mueva, y sólo retrocede si el elegido
 * cae fuera de la ventana.
 */
export function seriesAnchor(
  { month, year, latest }: PeriodKey & { latest: PeriodKey },
  count: number,
): PeriodKey | undefined {
  const distance = (latest.year - year) * 12 + latest.month - month;
  return distance < count ? undefined : { month, year };
}

/** Lugar del periodo en la serie; si no está, el último. */
export function indexOfPeriod(
  cycles: readonly PeriodKey[],
  { month, year }: PeriodKey,
) {
  const index = cycles.findIndex(
    (cycle) => cycle.month === month && cycle.year === year,
  );
  return index < 0 ? cycles.length - 1 : index;
}

/** Reparte filas en los ciclos a los que pertenecen. */
export function bucketByCycle<T>(
  rows: readonly T[],
  cycles: readonly CycleWindow[],
  getDate: (row: T) => Date,
): T[][] {
  const buckets = cycles.map((): T[] => []);
  for (const row of rows) {
    const date = getDate(row);
    const index = cycles.findIndex(({ from, to }) => from <= date && date < to);
    buckets[index]?.push(row);
  }
  return buckets;
}
