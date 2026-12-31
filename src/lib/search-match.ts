/** Minúsculas y sin acentos, con la misma longitud que el original. */
export const fold = (text: string) =>
  text
    .normalize("NFC")
    .replace(/./gsu, (char) => char.normalize("NFD")[0] ?? char)
    .toLowerCase();

export const words = (text: string) => fold(text).split(/\s+/).filter(Boolean);

/** Si el texto tiene todas las palabras, en cualquier orden y sin importar
 *  acentos. */
export function includesWords(text: string, search: string) {
  const content = fold(text);
  return words(search).every((word) => content.includes(word));
}

const ACCENTED: Record<string, string> = {
  a: "á",
  e: "é",
  i: "í",
  o: "ó",
  u: "ú",
  n: "ñ",
};

/**
 * Formas de escribir una palabra con y sin tilde: "cafe" también encuentra
 * "Café". En español una palabra lleva a lo más una, así que basta con probar
 * cada letra por separado, sin pedirle a la base la extensión `unaccent`.
 */
export function accentVariants(word: string) {
  const plain = fold(word);
  const variants = [plain];
  for (let index = 0; index < plain.length; index += 1) {
    const accented = ACCENTED[plain[index] ?? ""];
    if (accented) {
      variants.push(plain.slice(0, index) + accented + plain.slice(index + 1));
    }
  }
  return variants;
}

/**
 * Qué tan bien coincide una opción con lo escrito; 0 si no coincide. Cada
 * palabra tiene que aparecer en el nombre o al inicio de una palabra clave, y lo
 * que empieza igual que el nombre va primero.
 */
export function matchScore(
  label: string,
  search: string,
  keywords: string[] = [],
) {
  const query = words(search);
  if (query.length === 0) return 1;

  const name = fold(label);
  const extra = keywords.flatMap(words);

  const scores = query.map((word) => {
    if (name.startsWith(word)) return 1;
    if (name.includes(` ${word}`)) return 0.8;
    if (name.includes(word)) return 0.5;
    return extra.some((keyword) => keyword.startsWith(word)) ? 0.3 : 0;
  });

  return Math.min(...scores);
}

/** Tramos del texto que coinciden, para resaltarlos. */
export function matchRanges(label: string, search: string) {
  const name = fold(label);
  const marks = new Array<boolean>(label.length).fill(false);

  for (const word of words(search)) {
    const at = name.indexOf(word);
    if (at >= 0) marks.fill(true, at, at + word.length);
  }

  const parts: { text: string; isMatch: boolean }[] = [];
  for (let index = 0; index < label.length; index += 1) {
    const isMatch = marks[index] ?? false;
    const last = parts.at(-1);
    if (last?.isMatch === isMatch) last.text += label[index];
    else parts.push({ text: label[index] ?? "", isMatch });
  }
  return parts;
}
