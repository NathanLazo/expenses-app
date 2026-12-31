import "server-only";

import { env } from "~/env";

export type BillingInterval = "month" | "year";

export const priceIds: Record<BillingInterval, string | undefined> = {
  month: env.STRIPE_PRICE_MONTHLY,
  year: env.STRIPE_PRICE_YEARLY,
};

/**
 * El cobro se enciende completo o no se enciende. Con la llave pero sin webhook,
 * por ejemplo, se podría pagar y el espacio seguiría bloqueado.
 */
export const isBillingEnabled = Boolean(
  env.STRIPE_SECRET_KEY &&
    env.STRIPE_WEBHOOK_SECRET &&
    env.STRIPE_PRICE_MONTHLY &&
    env.STRIPE_PRICE_YEARLY,
);

const platformOwners = new Set(
  (env.PLATFORM_OWNER_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean),
);

export const isPlatformOwner = (email: string) =>
  platformOwners.has(email.toLowerCase());
