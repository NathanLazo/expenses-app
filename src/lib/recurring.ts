import {
  type CivilDate,
  addCivilDays,
  civilDate,
  civilDaysBetween,
  civilParts,
} from "~/lib/civil-date";

export const RECURRENCE_UNITS = ["WEEK", "MONTH", "YEAR"] as const;
export type RecurrenceUnit = (typeof RECURRENCE_UNITS)[number];

export interface RecurrenceRule {
  unit: RecurrenceUnit;
  /** Cada cuántas unidades se cobra. */
  every: number;
  /** Primer cobro; de aquí salen todos los demás. */
  anchorOn: CivilDate;
}

/** Semanas en un año, contando bisiestos: 365.25 / 7. */
const WEEKS_PER_YEAR = 365.25 / 7;

/**
 * El cobro número `index` contando desde el primero (0).
 *
 * Siempre se calcula desde el ancla. Sumar un mes al cobro anterior haría que
 * un cargo del día 31 pasara a 28 en febrero y ya nunca volviera al 31.
 */
export function occurrenceAt(rule: RecurrenceRule, index: number): CivilDate {
  if (rule.unit === "WEEK") {
    return addCivilDays(rule.anchorOn, index * rule.every * 7);
  }

  const { year, month, day } = civilParts(rule.anchorOn);
  const months = index * rule.every * (rule.unit === "YEAR" ? 12 : 1);
  return civilDate(year, month + months, day);
}

/** Índice del primer cobro que cae en `date` o después. */
function firstIndexFrom(rule: RecurrenceRule, date: CivilDate) {
  if (date <= rule.anchorOn) return 0;

  let index: number;
  if (rule.unit === "WEEK") {
    index = Math.floor(
      civilDaysBetween(rule.anchorOn, date) / (rule.every * 7),
    );
  } else {
    const from = civilParts(rule.anchorOn);
    const to = civilParts(date);
    const months = (to.year - from.year) * 12 + (to.month - from.month);
    index = Math.floor(months / (rule.every * (rule.unit === "YEAR" ? 12 : 1)));
  }

  // La estimación nunca se pasa; a lo más se queda un cobro corta.
  while (occurrenceAt(rule, index) < date) index += 1;
  return index;
}

/** Primer cobro que cae en `date` o después. */
export const occurrenceOnOrAfter = (rule: RecurrenceRule, date: CivilDate) =>
  occurrenceAt(rule, firstIndexFrom(rule, date));

/** Primer cobro estrictamente posterior a `date`. */
export const occurrenceAfter = (rule: RecurrenceRule, date: CivilDate) =>
  occurrenceOnOrAfter(rule, addCivilDays(date, 1));

/** Cobros en el rango `[from, to)`. */
export function occurrencesBetween(
  rule: RecurrenceRule,
  from: CivilDate,
  to: CivilDate,
  limit = 400,
): CivilDate[] {
  const dates: CivilDate[] = [];
  let index = firstIndexFrom(rule, from);
  let date = occurrenceAt(rule, index);

  while (date < to && dates.length < limit) {
    dates.push(date);
    index += 1;
    date = occurrenceAt(rule, index);
  }

  return dates;
}

/** Cuánto pesa al año un cargo, para comparar uno semanal con uno anual. */
export function yearlyAmount(
  amount: number,
  { unit, every }: Pick<RecurrenceRule, "unit" | "every">,
) {
  const perYear = { WEEK: WEEKS_PER_YEAR, MONTH: 12, YEAR: 1 }[unit];
  return (amount * perYear) / every;
}

const UNIT_LABELS: Record<
  RecurrenceUnit,
  { every: string; plural: string; short: string }
> = {
  WEEK: { every: "Cada semana", plural: "semanas", short: "sem" },
  MONTH: { every: "Cada mes", plural: "meses", short: "mes" },
  YEAR: { every: "Cada año", plural: "años", short: "año" },
};

export function recurrenceLabel({
  unit,
  every,
}: Pick<RecurrenceRule, "unit" | "every">) {
  return every === 1
    ? UNIT_LABELS[unit].every
    : `Cada ${every} ${UNIT_LABELS[unit].plural}`;
}

/** Sufijo para un importe: "$199 / mes", "$90 / 3 meses". */
export function recurrenceSuffix({
  unit,
  every,
}: Pick<RecurrenceRule, "unit" | "every">) {
  return every === 1
    ? UNIT_LABELS[unit].short
    : `${every} ${UNIT_LABELS[unit].plural}`;
}
