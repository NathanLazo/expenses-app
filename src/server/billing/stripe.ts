import "server-only";

import Stripe from "stripe";

import { env } from "~/env";
import { DomainError } from "~/server/api/contract";
import { isBillingEnabled } from "./config";

let client: Stripe | undefined;

export function getStripe() {
  if (!isBillingEnabled || !env.STRIPE_SECRET_KEY) {
    throw new DomainError("NOT_CONFIGURED", "El cobro no está configurado");
  }
  // La versión del API queda fijada por el SDK: así los tipos y las respuestas
  // siempre corresponden, y subirla es un cambio explícito de dependencia.
  client ??= new Stripe(env.STRIPE_SECRET_KEY, {
    maxNetworkRetries: 2,
    timeout: 15_000,
    appInfo: { name: "Zen Expenses" },
  });
  return client;
}
