import { z } from "zod";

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

/** Campo de importe para un formulario. Se guarda como texto y se lee con
 *  `parseAmount` al enviar. */
export const amountField = (currency: string, { isRequired = false } = {}) =>
  z.string().superRefine((text, ctx) => {
    const fail = (message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, message });

    const amount = parseAmount(text, currency);
    if (amount === null) {
      if (isRequired) fail("Escribe un monto");
    } else if (isRequired && amount === 0) {
      fail("Tiene que ser mayor a 0");
    } else if (amount > MAX_AMOUNT) {
      fail("Revisa el monto: es demasiado grande");
    }
  });
