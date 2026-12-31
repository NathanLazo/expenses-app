import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Compara sin que lo que tarda diga cuánto se parecen. La huella las deja del
 *  mismo largo, que `timingSafeEqual` exige. */
export const isSameSecret = (a: string, b: string) =>
  timingSafeEqual(digest(a), digest(b));
