import type Stripe from "stripe";
import { NextResponse } from "next/server";

import { env } from "~/env";
import { syncCustomer } from "~/server/billing/service";
import { isBillingEnabled } from "~/server/billing/config";
import { getStripe } from "~/server/billing/stripe";
import { db } from "~/server/db";

const HANDLED_EVENTS = new Set<string>([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "invoice.paid",
  "invoice.payment_failed",
]);

function customerOf(event: Stripe.Event) {
  const { customer } = event.data.object as {
    customer?: string | { id: string } | null;
  };
  return typeof customer === "string" ? customer : customer?.id;
}

/**
 * Avisos de Stripe. No usa la sesión: lo que lo autentica es la firma, que se
 * calcula sobre el cuerpo tal cual llegó (por eso `text()` y no `json()`).
 */
export async function POST(request: Request) {
  if (!isBillingEnabled || !env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Cobro apagado" }, { status: 501 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Falta la firma" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(
      await request.text(),
      signature,
      env.STRIPE_WEBHOOK_SECRET,
    );
  } catch {
    return NextResponse.json({ error: "Firma no válida" }, { status: 400 });
  }

  const customer = HANDLED_EVENTS.has(event.type) ? customerOf(event) : null;
  if (!customer) return NextResponse.json({ received: true });

  try {
    await syncCustomer(db, customer);
    return NextResponse.json({ received: true });
  } catch (error) {
    // Con un 500 Stripe lo reintenta durante días hasta que entre.
    console.error("[stripe/webhook]", event.type, error);
    return NextResponse.json({ error: "Reintentar" }, { status: 500 });
  }
}
