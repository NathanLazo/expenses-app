import { localeFor, moneyDigits } from "~/lib/format";
import { roundToCents } from "~/lib/income";

/** Tope de los importes: más que esto es un dedazo. */
const MAX_AMOUNT = 1_000_000_000;

/** Quita todo lo que no puede ir en un importe, como el signo al pegar "$ 120". */
export const cleanAmountText = (text: string) => text.replace(/[^\d.,]/g, "");

const groupSeparator = (currency: string) =>
  new Intl.NumberFormat(localeFor(currency))
    .formatToParts(12345)
    .find(({ type }) => type === "group")?.value ?? ",";

/**
 * Lee un importe escrito a mano: "1200", "1,200.50" o "1.200,50". `null` si
 * está vacío. `parseFloat` no sirve aquí: de "1,200" lee 1.
 */
export function parseAmount(text: string, currency: string): number | null {
  const raw = cleanAmountText(text);
  if (!/\d/.test(raw)) return null;

  const dot = raw.lastIndexOf(".");
  const comma = raw.lastIndexOf(",");
  let decimalAt = Math.max(dot, comma);

  if (decimalAt >= 0) {
    const separator = raw[decimalAt] ?? "";
    const isRepeated = raw.indexOf(separator) !== decimalAt;
    // Con un solo separador y tres dígitos después son miles, no milésimas.
    const isGroup =
      Math.min(dot, comma) < 0 &&
      separator === groupSeparator(currency) &&
      raw.length - decimalAt === 4;
    if (isRepeated || isGroup) decimalAt = -1;
  }

  const digits = (part: string) => part.replace(/\D/g, "") || "0";
  const whole = digits(decimalAt < 0 ? raw : raw.slice(0, decimalAt));
  const fraction = decimalAt < 0 ? "0" : digits(raw.slice(decimalAt + 1));
  return roundToCents(Number(`${whole}.${fraction}`));
}

/** El importe como se escribiría en el campo, sin el signo de la moneda. */
export function amountToText(
  amount: number | null | undefined,
  currency: string,
) {
  if (amount === null || amount === undefined) return "";
  const digits = moneyDigits(amount, currency);
  return new Intl.NumberFormat(localeFor(currency), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount);
}

/** Qué tiene de malo un importe escrito a mano, o `null` si sirve. */
export function amountProblem(
  text: string,
  currency: string,
  { isRequired = false } = {},
) {
  const amount = parseAmount(text, currency);
  if (amount === null) return isRequired ? "Escribe un monto" : null;
  if (isRequired && amount === 0) return "Tiene que ser mayor a 0";
  if (amount > MAX_AMOUNT) return "Revisa el monto: es demasiado grande";
  return null;
}
