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

/** Ciudades que la base de zonas horarias escribe sin acentos o en inglés. */
const CITY_NAMES: Record<string, string> = {
  Mexico_City: "Ciudad de México",
  Cancun: "Cancún",
  Merida: "Mérida",
  Ciudad_Juarez: "Ciudad Juárez",
  Mazatlan: "Mazatlán",
  Bahia_Banderas: "Bahía de Banderas",
  Bogota: "Bogotá",
  Panama: "Panamá",
  Asuncion: "Asunción",
  New_York: "Nueva York",
  Los_Angeles: "Los Ángeles",
  London: "Londres",
  Berlin: "Berlín",
  Tokyo: "Tokio",
};

/** "America/Mexico_City" se lee mejor como "Ciudad de México". */
export function timeZoneCity(timeZone: string) {
  const city = timeZone.split("/").at(-1) ?? timeZone;
  return CITY_NAMES[city] ?? city.replaceAll("_", " ");
}
