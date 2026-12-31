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

const ownerEmails = new Set(
  (env.PLATFORM_OWNER_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean),
);

export const isOwnerEmail = (email: string) =>
  ownerEmails.has(email.toLowerCase());

/** Hacen falta las dos cosas: estar en la lista y haberlo comprobado con la
 *  contraseña inicial. */
export const isPlatformOwner = (user: {
  email: string;
  isPlatformOwner: boolean;
}) => user.isPlatformOwner && isOwnerEmail(user.email);
