import { createHash } from "node:crypto";

import { type CivilDate, civilParts } from "~/lib/civil-date";
import type { RecurrenceRule } from "~/lib/recurring";

/**
 * Id del evento en Google, derivado del recordatorio. Que sea fijo hace que
 * reintentar una sincronización a medias actualice el mismo evento en vez de
 * duplicarlo. Google sólo admite `0-9a-v`, y un hash en hexadecimal cabe ahí.
 */
export const calendarEventId = (reminderId: string) =>
  createHash("sha256").update(reminderId).digest("hex").slice(0, 40);

/**
 * La misma regla con la que la app calcula los cobros, en formato iCalendar.
 *
 * Los meses y años van como `MONTHLY` para poder expresar "el 31, o el último
 * día si el mes es más corto": se listan los días candidatos y `BYSETPOS=-1` se
 * queda con el último que exista en ese mes.
 */
export function recurrenceToRRule({ unit, every, anchorOn }: RecurrenceRule) {
  if (unit === "WEEK") return `RRULE:FREQ=WEEKLY;INTERVAL=${every}`;

  const interval = every * (unit === "YEAR" ? 12 : 1);
  const { day } = civilParts(anchorOn);
  const base = `RRULE:FREQ=MONTHLY;INTERVAL=${interval}`;

  if (day === 31) return `${base};BYMONTHDAY=-1`;
  if (day > 28) {
    const days = [28, 29, 30].filter((candidate) => candidate <= day);
    return `${base};BYMONTHDAY=${days.join(",")};BYSETPOS=-1`;
  }
  return `${base};BYMONTHDAY=${day}`;
}

const START = "09:00:00";
const END = "09:15:00";

export interface ReminderEvent {
  name: string;
  amountLabel: string;
  categoryName: string;
  notes: string | null;
  rule: RecurrenceRule;
  nextOn: CivilDate;
  daysBefore: number[];
  byEmail: boolean;
  timeZone: string;
  appUrl: string;
}

/**
 * Evento con hora y no de todo el día: en los de todo el día Google cuenta los
 * minutos del aviso desde la medianoche, y "un día antes" sonaría a las 12 de
 * la noche. Va como `transparent` para no marcar a nadie como ocupado.
 */
export function buildReminderEvent(input: ReminderEvent) {
  const methods = input.byEmail
    ? (["popup", "email"] as const)
    : (["popup"] as const);

  return {
    status: "confirmed",
    summary: `${input.name} · ${input.amountLabel}`,
    description: [
      `Cobro de tu suscripción (${input.categoryName}).`,
      input.notes,
      input.appUrl,
    ]
      .filter(Boolean)
      .join("\n\n"),
    start: { dateTime: `${input.nextOn}T${START}`, timeZone: input.timeZone },
    end: { dateTime: `${input.nextOn}T${END}`, timeZone: input.timeZone },
    recurrence: [recurrenceToRRule(input.rule)],
    transparency: "transparent",
    reminders: {
      useDefault: false,
      overrides: input.daysBefore.flatMap((days) =>
        methods.map((method) => ({ method, minutes: days * 24 * 60 })),
      ),
    },
    source: { title: "Zen Expenses", url: input.appUrl },
  };
}
