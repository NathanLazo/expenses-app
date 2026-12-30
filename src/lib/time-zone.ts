import type { CurrencyCode } from "~/lib/format";

/** Zona horaria del dispositivo, en formato IANA. */
export const deviceTimeZone = () =>
  Intl.DateTimeFormat().resolvedOptions().timeZone;

const MEXICO = new Set([
  "America/Mexico_City",
  "America/Tijuana",
  "America/Monterrey",
  "America/Cancun",
  "America/Merida",
  "America/Chihuahua",
  "America/Ciudad_Juarez",
  "America/Hermosillo",
  "America/Mazatlan",
  "America/Matamoros",
  "America/Ojinaga",
  "America/Bahia_Banderas",
]);

/** Moneda más probable según la zona horaria. Sólo preselecciona. */
export function currencyForTimeZone(timeZone: string): CurrencyCode {
  if (MEXICO.has(timeZone)) return "MXN";
  if (timeZone === "America/Bogota") return "COP";
  if (timeZone.startsWith("America/Argentina")) return "ARS";
  if (timeZone.startsWith("Europe/")) return "EUR";
  return "USD";
}

/** "America/Mexico_City" se lee mejor como "Mexico City". */
export const timeZoneCity = (timeZone: string) =>
  (timeZone.split("/").at(-1) ?? timeZone).replaceAll("_", " ");
