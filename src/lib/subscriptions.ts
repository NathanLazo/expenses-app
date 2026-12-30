import type { Subscription } from "~/lib/api-types";
import { type CivilDate, civilDate, civilParts } from "~/lib/civil-date";
import { roundToCents } from "~/lib/income";
import { occurrencesBetween } from "~/lib/recurring";
import { capitalize } from "~/lib/text";

export type Charge = {
  subscription: Subscription;
  on: CivilDate;
  amount: number;
  /** Ya se registró como gasto. */
  isCharged: boolean;
};

export type ChargeMonth = {
  year: number;
  /** De 0 a 11, como en `Date`. */
  month: number;
  charges: Charge[];
  charged: number;
  pending: number;
  total: number;
};

export const sumOf = (charges: readonly Charge[]) =>
  roundToCents(charges.reduce((total, { amount }) => total + amount, 0));

/**
 * Los cobros de los próximos meses, empezando por el actual. Los que ya pasaron
 * salen de los gastos registrados; los que faltan, de la regla de cada
 * suscripción activa.
 */
export function buildChargeMonths(
  subscriptions: readonly Subscription[],
  today: CivilDate,
  count = 12,
): ChargeMonth[] {
  const { year, month } = civilParts(today);
  const end = civilDate(year, month + count, 1);

  const byMonth = new Map<string, Charge[]>();
  const add = (charge: Charge) => {
    const key = charge.on.slice(0, 7);
    const list = byMonth.get(key);
    if (list) list.push(charge);
    else byMonth.set(key, [charge]);
  };

  for (const subscription of subscriptions) {
    for (const { on, amount } of subscription.recentCharges) {
      add({ subscription, on, amount, isCharged: true });
    }
    if (subscription.status !== "ACTIVE") continue;
    for (const on of occurrencesBetween(
      subscription,
      subscription.nextOn,
      end,
    )) {
      add({ subscription, on, amount: subscription.amount, isCharged: false });
    }
  }

  return Array.from({ length: count }, (_, index) => {
    const start = civilDate(year, month + index, 1);
    const charges = (byMonth.get(start.slice(0, 7)) ?? []).sort(
      (a, b) =>
        a.on.localeCompare(b.on) ||
        a.subscription.name.localeCompare(b.subscription.name),
    );
    const parts = civilParts(start);

    return {
      year: parts.year,
      month: parts.month,
      charges,
      charged: sumOf(charges.filter(({ isCharged }) => isCharged)),
      pending: sumOf(charges.filter(({ isCharged }) => !isCharged)),
      total: sumOf(charges),
    };
  });
}

/** No llega todos los meses: es la que hace que un mes cueste más que otro. */
export const isOccasional = ({
  unit,
  every,
}: Pick<Subscription, "unit" | "every">) =>
  unit === "YEAR" || (unit === "MONTH" && every > 1);

/** Cuánto pesan al año las que siguen activas. */
export const yearlyTotal = (subscriptions: readonly Subscription[]) =>
  roundToCents(
    subscriptions
      .filter(({ status }) => status === "ACTIVE")
      .reduce((total, { yearlyAmount }) => total + yearlyAmount, 0),
  );

export const REMINDER_OPTIONS = [
  { days: 0, label: "El mismo día", short: "mismo día" },
  { days: 1, label: "1 día antes", short: "1 día" },
  { days: 3, label: "3 días antes", short: "3 días" },
  { days: 7, label: "1 semana antes", short: "1 semana" },
  { days: 14, label: "2 semanas antes", short: "2 semanas" },
] as const;

export const MAX_REMINDERS = 2;

/** "3 días antes" o, con dos avisos, "1 día y 1 semana". */
export function reminderLabel(daysBefore: readonly number[]) {
  const options = [...daysBefore]
    .sort((a, b) => a - b)
    .map(
      (days) =>
        REMINDER_OPTIONS.find((option) => option.days === days) ?? {
          label: `${days} días antes`,
          short: `${days} días`,
        },
    );
  return options.length === 1
    ? (options[0]?.label ?? "")
    : capitalize(options.map(({ short }) => short).join(" y "));
}
