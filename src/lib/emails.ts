import { z } from "zod";

const email = z.string().email().max(254);

/** Separa lo que alguien pegó de un chat o de una hoja: comas, punto y coma,
 *  espacios o renglones. Sin repetidos. */
export function parseEmails(text: string) {
  const all = new Set(
    text
      .toLowerCase()
      .split(/[\s,;]+/)
      .filter(Boolean),
  );
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const item of all) {
    (email.safeParse(item).success ? valid : invalid).push(item);
  }
  return { valid, invalid };
}
