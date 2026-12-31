import { format, isSameDay, isSameYear } from "date-fns";
import { es } from "date-fns/locale";

import {
  addCivilDays,
  type CivilDate,
  civilDaysBetween,
  civilToLocal,
} from "~/lib/civil-date";

export const CURRENCIES = [
  { value: "USD", label: "USD · Dólar estadounidense", locale: "en-US" },
  { value: "EUR", label: "EUR · Euro", locale: "es-ES" },
  { value: "MXN", label: "MXN · Peso mexicano", locale: "es-MX" },
  { value: "COP", label: "COP · Peso colombiano", locale: "es-CO" },
  { value: "ARS", label: "ARS · Peso argentino", locale: "es-AR" },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]["value"];

export const DEFAULT_CURRENCY: CurrencyCode = "USD";

export function localeFor(currency: string) {
  return CURRENCIES.find((c) => c.value === currency)?.locale ?? "es-MX";
}

/**
 * `currency` llega como string desde la base de datos, así que se normaliza
 * aquí en vez de confiar en el tipo.
 */
function safeCurrency(currency: string) {
  return /^[A-Z]{3}$/.test(currency) ? currency : DEFAULT_CURRENCY;
}

/** Decimales de un importe. Los centavos del peso colombiano no se usan, y cada
 *  navegador decide distinto si enseñarlos: aquí sólo salen si los hay. */
export const moneyDigits = (amount: number, currency: string) =>
  currency === "COP" && Number.isInteger(amount) ? 0 : 2;

function currencyFormat(amount: number, currency: string) {
  const code = safeCurrency(currency);
  const digits = moneyDigits(amount, code);
  return new Intl.NumberFormat(localeFor(code), {
    style: "currency",
    currency: code,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** Formatea un monto con el símbolo y separadores de la moneda configurada. */
export const formatCurrency = (
  amount: number,
  currency: string = DEFAULT_CURRENCY,
) => currencyFormat(amount, currency).format(amount);

/** El mismo texto en partes, para dar otro peso a los decimales. */
export const currencyParts = (amount: number, currency: string) =>
  currencyFormat(amount, currency).formatToParts(amount);

/** Versión compacta para ejes de gráficas y espacios estrechos ($1.2k). */
export function formatCompactCurrency(
  amount: number,
  currency: string = DEFAULT_CURRENCY,
) {
  const code = safeCurrency(currency);
  return new Intl.NumberFormat(localeFor(code), {
    style: "currency",
    currency: code,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(amount);
}

/**
 * Título visible de un gasto. La descripción es opcional, así que cuando falta
 * se usa el nombre de la categoría para no dejar la fila sin texto.
 */
export function formatExpenseTitle(expense: {
  description: string | null;
  category: { name: string };
}) {
  return hasExpenseDescription(expense)
    ? expense.description!.trim()
    : expense.category.name;
}

/** True cuando el gasto trae nota propia (y no el nombre de la categoría). */
export function hasExpenseDescription(expense: { description: string | null }) {
  return Boolean(expense.description?.trim());
}

/** Con más de medio año de distancia, un día sin su año se presta a confusión. */
const NEEDS_YEAR_AFTER_DAYS = 183;
const needsYear = (day: CivilDate, today: CivilDate) =>
  Math.abs(civilDaysBetween(today, day)) > NEEDS_YEAR_AFTER_DAYS;

/** "Hoy", "Ayer", "lunes 28 de diciembre"; en corto, "lun 28 dic". */
export function formatDayLabel(
  day: CivilDate,
  today: CivilDate,
  { isShort = false } = {},
) {
  if (day === today) return "Hoy";
  if (day === addCivilDays(today, -1)) return "Ayer";
  if (day === addCivilDays(today, 1)) return "Mañana";

  const isFar = needsYear(day, today);
  const pattern = isShort
    ? isFar
      ? "d MMM yyyy"
      : "EEE d MMM"
    : isFar
      ? "d 'de' MMMM 'de' yyyy"
      : "EEEE d 'de' MMMM";
  return format(civilToLocal(day), pattern, { locale: es });
}

/** "14 de diciembre". Con `today`, lleva el año si queda lejos. */
export const formatDayOfMonth = (day: CivilDate, today?: CivilDate) =>
  format(
    civilToLocal(day),
    today && needsYear(day, today) ? "d 'de' MMMM 'de' yyyy" : "d 'de' MMMM",
    { locale: es },
  );

/** "15 de noviembre al 14 de diciembre", con `endsOn` ya fuera del rango. */
export function formatLongRange(startsOn: CivilDate, endsOn: CivilDate) {
  const day = (value: CivilDate) =>
    format(civilToLocal(value), "d 'de' MMMM", { locale: es });
  return `${day(startsOn)} al ${day(addCivilDays(endsOn, -1))}`;
}

/** Con un decimal sólo debajo de 10%, donde sí cambia la lectura. */
export function formatPercent(
  value: number,
  currency: string = DEFAULT_CURRENCY,
) {
  const format = (percent: number, digits: number) =>
    `${new Intl.NumberFormat(localeFor(currency), { maximumFractionDigits: digits }).format(percent)}%`;
  if (value > 0 && value < 0.05) return `<${format(0.1, 1)}`;
  return format(value, value < 10 ? 1 : 0);
}

export const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

/** "en diciembre" o, si el corte no es el día 1, "en el periodo". */
export const inPeriod = (month: number, cycleStartDay: number) =>
  cycleStartDay === 1
    ? `en ${(MONTH_NAMES[month] ?? "").toLowerCase()}`
    : "en el periodo";

/** "de diciembre", "de diciembre de 2025" o, si el corte no es el día 1, "del 15
 *  nov al 14 dic". Para completar "Balance …". */
export function ofPeriod(
  { month, year, startsOn, endsOn }: PeriodName,
  cycleStartDay: number,
  today: CivilDate,
) {
  if (normalizeCycleStartDay(cycleStartDay) !== 1) {
    const day = (value: CivilDate) => formatDayTick(civilToLocal(value));
    return `del ${day(startsOn)} al ${day(addCivilDays(endsOn, -1))}`;
  }
  const name = (MONTH_NAMES[month] ?? "").toLowerCase();
  return today.startsWith(`${year}-`) ? `de ${name}` : `de ${name} de ${year}`;
}

type PeriodName = {
  month: number;
  year: number;
  startsOn: CivilDate;
  endsOn: CivilDate;
};

export function formatMonthLabel(month: number, year: number) {
  const name = MONTH_NAMES[month] ?? "";
  return year === new Date().getFullYear() ? name : `${name} ${year}`;
}

/** "12 de marzo" para el año en curso, "12 de marzo de 2024" en otro caso. */
export function formatExpenseDate(date: Date | string) {
  const value = typeof date === "string" ? new Date(date) : date;
  const now = new Date();

  if (isSameDay(value, now)) return "Hoy";

  return format(value, isSameYear(value, now) ? "d 'de' MMMM" : "PPP", {
    locale: es,
  });
}

/** Etiqueta corta para los ejes de las gráficas diarias ("15 ago"). */
export function formatDayTick(date: Date) {
  return format(date, "d MMM", { locale: es });
}

export function formatLongDate(date: Date | string) {
  const value = typeof date === "string" ? new Date(date) : date;
  return format(value, "PPP", { locale: es });
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/** El día de corte se limita a 1-28 para que exista en todos los meses. */
export function normalizeCycleStartDay(cycleStartDay: number) {
  return Math.min(Math.max(Math.trunc(cycleStartDay) || 1, 1), 28);
}

/**
 * Con corte el día 1 basta el nombre del mes; con cualquier otro el periodo
 * cruza dos meses y hay que mostrar el rango completo.
 */
export function formatPeriodLabel(
  cycleStartDay: number,
  start: Date,
  end: Date,
) {
  if (normalizeCycleStartDay(cycleStartDay) === 1) {
    return formatMonthLabel(start.getMonth(), start.getFullYear());
  }

  const lastDay = new Date(end.getTime() - MS_PER_DAY);
  return `${format(start, "d MMM", { locale: es })} - ${format(lastDay, "d MMM", { locale: es })}`;
}
