/** Texto opcional capturado en un formulario: vacío o sólo espacios es `null`,
 *  para que "sin nota" se guarde de una sola forma. */
export function cleanText(value: string | null | undefined): string | null {
  const text = value?.trim();
  if (!text) return null;
  return text;
}

/** Sólo la primera letra: "marzo de 2027" pasa a "Marzo de 2027". */
export const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

/** Iniciales para un avatar sin foto. */
export function initials(value: string) {
  const words = value.trim().split(/\s+/);
  const letters =
    words.length > 1 ? [words[0]?.[0], words.at(-1)?.[0]] : [words[0]?.[0]];
  return letters.join("").toUpperCase() || "?";
}
