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

const CONJUNCTION = new Intl.ListFormat("es-MX", { type: "conjunction" });

/** "Casa", "Casa y Súper" o "Casa y 3 más". */
export function listNames(names: readonly string[]) {
  const [first] = names;
  return names.length > 2 && first
    ? `${first} y ${names.length - 1} más`
    : CONJUNCTION.format(names);
}

const NAME_SUFFIX = /^(jr|sr|ii|iii|iv)\.?$/i;

/** Iniciales para un avatar sin foto. Toma letras completas, con sus acentos: un
 *  emoji o un signo no son inicial, y "III" no es un apellido. */
export function initials(value: string) {
  const letters = value
    .split(/\s+/)
    .filter((word, index) => index === 0 || !NAME_SUFFIX.test(word))
    .flatMap((word) => /[\p{L}\p{N}]\p{M}*/u.exec(word)?.[0] ?? []);
  const [first, last] = [letters[0], letters.at(-1)];
  return (
    letters.length > 1 ? `${first}${last}` : (first ?? "?")
  ).toUpperCase();
}
