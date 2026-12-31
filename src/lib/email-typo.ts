const COMMON_DOMAINS = [
  "gmail.com",
  "hotmail.com",
  "outlook.com",
  "icloud.com",
  "yahoo.com",
  "yahoo.com.mx",
  "live.com.mx",
  "proton.me",
];

function distance(a: string, b: string) {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        (previous[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (previous[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length] ?? 0;
}

/**
 * Propone la dirección corregida cuando el dominio se parece a uno conocido
 * ("gmial.com"). Con un correo mal escrito se crea una cuenta a la que nunca
 * llega nada, y nadie se entera.
 */
export function suggestEmail(email: string): string | null {
  const [user, domain] = email.trim().toLowerCase().split("@");
  if (!user || !domain || COMMON_DOMAINS.includes(domain)) return null;

  const match = COMMON_DOMAINS.find(
    (candidate) => distance(domain, candidate) <= 2,
  );
  return match ? `${user}@${match}` : null;
}
