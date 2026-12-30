/**
 * Fecha de calendario sin hora ni zona, como texto `YYYY-MM-DD`.
 *
 * Un cobro "del día 5" es el día 5 en cualquier lado. Con `Date` eso no se
 * cumple: el día 5 a medianoche en Ciudad de México sigue siendo el 4 en
 * Tijuana. Como texto, además, se comparan con `<` y `>`.
 */
export type CivilDate = string;

const PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const pad = (value: number) => String(value).padStart(2, "0");

export const daysInMonth = (year: number, monthIndex: number) =>
  new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

/** Acepta meses fuera de rango (12 es enero del año siguiente) y recorta el día
 *  al último del mes: 31 de febrero es 28 o 29. */
export function civilDate(
  year: number,
  monthIndex: number,
  day: number,
): CivilDate {
  const first = new Date(Date.UTC(year, monthIndex, 1));
  const y = first.getUTCFullYear();
  const m = first.getUTCMonth();
  return `${y}-${pad(m + 1)}-${pad(Math.min(day, daysInMonth(y, m)))}`;
}

export function isCivilDate(value: string): value is CivilDate {
  if (!PATTERN.test(value)) return false;
  const { year, month, day } = civilParts(value);
  return day <= daysInMonth(year, month);
}

/** `month` va de 0 a 11, igual que en `Date`. */
export function civilParts(value: CivilDate) {
  const [year = 0, month = 1, day = 1] = value.split("-").map(Number);
  return { year, month: month - 1, day };
}

/** Medianoche UTC, que es como Prisma lee y escribe las columnas `@db.Date`. */
export const civilToUtc = (value: CivilDate) =>
  new Date(`${value}T00:00:00.000Z`);

export const utcToCivil = (value: Date): CivilDate =>
  value.toISOString().slice(0, 10);

/**
 * Mediodía UTC de ese día. Es la hora de los gastos generados: cae en el mismo
 * día de calendario en todas las zonas de UTC-12 a UTC+11.
 */
export const civilToNoonUtc = (value: CivilDate) =>
  new Date(`${value}T12:00:00.000Z`);

/** Medianoche local, para dar formato con date-fns o llenar un calendario. */
export function civilToLocal(value: CivilDate) {
  const { year, month, day } = civilParts(value);
  return new Date(year, month, day);
}

export const localToCivil = (value: Date): CivilDate =>
  `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;

export function addCivilDays(value: CivilDate, days: number): CivilDate {
  const date = civilToUtc(value);
  date.setUTCDate(date.getUTCDate() + days);
  return utcToCivil(date);
}

export function civilDaysBetween(from: CivilDate, to: CivilDate) {
  return Math.round(
    (civilToUtc(to).getTime() - civilToUtc(from).getTime()) / 86_400_000,
  );
}

export function isTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const dayFormats = new Map<string, Intl.DateTimeFormat>();

/** Qué día es en una zona horaria. Sin zona, la de la máquina que lo ejecuta. */
export function civilToday(
  timeZone?: string | null,
  now = new Date(),
): CivilDate {
  const key = timeZone ?? "";
  let format = dayFormats.get(key);
  if (!format) {
    // `en-CA` escribe las fechas como YYYY-MM-DD.
    format = new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone && isTimeZone(timeZone) ? timeZone : undefined,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    dayFormats.set(key, format);
  }
  return format.format(now);
}

const offsetFormats = new Map<string, Intl.DateTimeFormat>();

/** Cuánto adelanta el reloj de pared de una zona respecto a UTC, en ms. */
function zoneOffset(timeZone: string, instant: number) {
  let format = offsetFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    offsetFormats.set(timeZone, format);
  }

  const parts = Object.fromEntries(
    format.formatToParts(instant).map(({ type, value }) => [type, +value]),
  );
  const { year = 0, month = 1, day = 1, hour = 0, minute = 0 } = parts;
  const wall = Date.UTC(year, month - 1, day, hour, minute, parts.second);
  return wall - Math.trunc(instant / 1000) * 1000;
}

/**
 * Instante en que empieza ese día en una zona horaria. El servidor corre en UTC,
 * así que sin esto los gastos de la noche del último día del ciclo caerían en
 * el siguiente.
 */
export function civilDayStart(value: CivilDate, timeZone?: string | null) {
  if (!timeZone || !isTimeZone(timeZone)) return civilToLocal(value);

  const midnight = civilToUtc(value).getTime();
  // Dos pasadas: la primera mide el desfase a medianoche UTC, que puede caer
  // del otro lado de un cambio de horario.
  const guess = midnight - zoneOffset(timeZone, midnight);
  return new Date(midnight - zoneOffset(timeZone, guess));
}

/**
 * Fecha y hora con la que se guarda un movimiento de ese día. Si es de hoy, la
 * hora actual, para que la lista conserve el orden en que se registró; si no, el
 * mediodía. Al editar sin cambiar el día se respeta la hora original.
 */
export function civilMoment(
  day: CivilDate,
  timeZone: string | null,
  original?: Date,
) {
  if (original && civilToday(timeZone, original) === day) return original;
  if (civilToday(timeZone) === day) return new Date();
  return new Date(civilDayStart(day, timeZone).getTime() + 12 * 3_600_000);
}
