import "server-only";

import type { PrismaClient } from "@prisma/client";
import type Stripe from "stripe";

import type { WorkspaceAccess } from "~/lib/plan";
import { turnsToday } from "~/server/ai/quota";
import { DomainError } from "~/server/api/contract";
import { appUrl } from "~/server/app-url";
import type { Viewer } from "~/server/workspace/viewer";
import { isPaidStatus } from "./access";
import { type BillingInterval, isBillingEnabled, priceIds } from "./config";
import { getStripe } from "./stripe";

const HOUR = 60 * 60 * 1000;

/** Stripe exige que el fin de la prueba quede al menos a 48 horas. */
const MIN_TRIAL_AHEAD = 48 * HOUR;

/** Una suscripción en estos estados ya no va a cobrar nunca. */
const ENDED_STATUSES = new Set(["canceled", "incomplete_expired"]);

interface PlanPrice {
  amount: number;
  currency: string;
}

let priceCache:
  | { readAt: number; prices: Record<BillingInterval, PlanPrice> }
  | undefined;

/**
 * El precio se lee de Stripe y no de una constante, para que lo que enseña la
 * pantalla sea siempre lo que se va a cobrar.
 */
async function getPlanPrices() {
  if (priceCache && Date.now() - priceCache.readAt < HOUR) {
    return priceCache.prices;
  }

  const read = async (interval: BillingInterval): Promise<PlanPrice> => {
    const price = await getStripe().prices.retrieve(priceIds[interval] ?? "");
    if (price.unit_amount === null) {
      throw new Error(`El precio ${interval} no tiene un monto fijo`);
    }
    // `unit_amount` viene en la unidad mínima: centavos en casi todas, pero hay
    // monedas sin decimales (JPY, CLP) donde ya es el monto completo.
    const digits =
      new Intl.NumberFormat("en", {
        style: "currency",
        currency: price.currency,
      }).resolvedOptions().maximumFractionDigits ?? 2;

    return {
      amount: price.unit_amount / 10 ** digits,
      currency: price.currency.toUpperCase(),
    };
  };

  const [month, year] = await Promise.all([read("month"), read("year")]);
  priceCache = { readAt: Date.now(), prices: { month, year } };
  return priceCache.prices;
}

/** Suscribirse durante la prueba no se come los días que quedan: devuelve hasta
 *  cuándo se respeta, o `null` si el cobro es inmediato. */
const trialToKeep = ({ trialEndsAt }: WorkspaceAccess) =>
  trialEndsAt && trialEndsAt.getTime() - Date.now() > MIN_TRIAL_AHEAD
    ? trialEndsAt
    : null;

export async function getBillingOverview(db: PrismaClient, viewer: Viewer) {
  const { workspaceId } = viewer;

  const [billing, members, invitations, aiToday] = await Promise.all([
    db.workspaceBilling.findUnique({
      where: { workspaceId },
      select: {
        status: true,
        interval: true,
        currentPeriodEnd: true,
        cancelAtPeriodEnd: true,
        stripeSubscriptionId: true,
      },
    }),
    db.membership.count({ where: { workspaceId } }),
    db.invitation.count({ where: { workspaceId } }),
    turnsToday(db, viewer),
  ]);

  let prices: Record<BillingInterval, PlanPrice> | null = null;
  if (isBillingEnabled && viewer.access.reason !== "EXEMPT") {
    try {
      prices = await getPlanPrices();
    } catch (error) {
      // Sin precios la pantalla sigue sirviendo para ver el estado del plan.
      console.error("[billing] no se pudieron leer los precios", error);
    }
  }

  return {
    isEnabled: isBillingEnabled,
    canManage: viewer.role === "OWNER",
    access: viewer.access,
    usage: { seats: members + invitations, aiToday },
    /** Cuándo sería el primer cobro si se suscribe ahora; `null`, hoy mismo. */
    firstChargeAt: trialToKeep(viewer.access),
    subscription: billing?.stripeSubscriptionId
      ? {
          status: billing.status,
          /** Ya no cobra: se puede contratar otra. */
          isEnded: ENDED_STATUSES.has(billing.status ?? ""),
          interval: billing.interval,
          currentPeriodEnd: billing.currentPeriodEnd,
          cancelAtPeriodEnd: billing.cancelAtPeriodEnd,
        }
      : null,
    prices,
  };
}

/** Cierra las páginas de pago que quedaron abiertas: pagar dos dejaría dos
 *  suscripciones cobrándose a la vez. */
async function expireOpenCheckouts(customer: string) {
  const { sessions } = getStripe().checkout;
  const { data } = await sessions.list({
    customer,
    status: "open",
    limit: 100,
  });
  await Promise.all(data.map(({ id }) => sessions.expire(id)));
}

/** Un solo cliente de Stripe por espacio, aunque se pulse el botón dos veces. */
async function ensureCustomer(db: PrismaClient, viewer: Viewer) {
  const { workspaceId } = viewer;
  const existing = await db.workspaceBilling.findUnique({
    where: { workspaceId },
    select: { stripeCustomerId: true },
  });
  if (existing) return existing.stripeCustomerId;

  const customer = await getStripe().customers.create(
    {
      email: viewer.email,
      name: viewer.workspaceName,
      metadata: { workspaceId },
    },
    { idempotencyKey: `customer:${workspaceId}` },
  );

  await db.workspaceBilling.upsert({
    where: { workspaceId },
    create: { workspaceId, stripeCustomerId: customer.id },
    update: {},
  });
  return customer.id;
}

export async function createCheckout(
  db: PrismaClient,
  viewer: Viewer,
  interval: BillingInterval,
) {
  if (viewer.access.reason === "EXEMPT") {
    throw new DomainError("CONFLICT", "Este espacio no paga suscripción");
  }

  const stripe = getStripe();
  const customer = await ensureCustomer(db, viewer);
  await expireOpenCheckouts(customer);

  // Se pregunta a Stripe y no a la copia local: si el webhook va atrasado, abrir
  // otro pago terminaría en dos suscripciones cobrándose a la vez.
  const current = await readSubscription(customer);
  if (current && !ENDED_STATUSES.has(current.status)) {
    await syncCustomer(db, customer);
    throw new DomainError(
      "CONFLICT",
      "Este espacio ya tiene una suscripción. Adminístrala desde el portal",
    );
  }

  const trialEndsAt = trialToKeep(viewer.access);
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: viewer.workspaceId,
    line_items: [{ price: priceIds[interval], quantity: 1 }],
    subscription_data: {
      metadata: { workspaceId: viewer.workspaceId },
      ...(trialEndsAt && {
        trial_end: Math.floor(trialEndsAt.getTime() / 1000),
      }),
    },
    allow_promotion_codes: true,
    locale: "es-419",
    success_url: appUrl("/settings/billing?pago=listo"),
    cancel_url: appUrl("/settings/billing"),
  });

  if (!session.url) throw new Error("Stripe no devolvió la página de pago");
  return { url: session.url };
}

export async function createPortal(db: PrismaClient, viewer: Viewer) {
  const billing = await db.workspaceBilling.findUnique({
    where: { workspaceId: viewer.workspaceId },
    select: { stripeCustomerId: true },
  });
  if (!billing) {
    throw new DomainError("NOT_FOUND", "Este espacio todavía no tiene un plan");
  }

  const session = await getStripe().billingPortal.sessions.create({
    customer: billing.stripeCustomerId,
    return_url: appUrl("/settings/billing"),
  });
  return { url: session.url };
}

/** La suscripción que cuenta: la que sigue viva, o si no la más reciente. */
async function readSubscription(
  customer: string,
): Promise<Stripe.Subscription | null> {
  const { data } = await getStripe().subscriptions.list({
    customer,
    status: "all",
    limit: 20,
  });

  return (
    data.find((item) => isPaidStatus(item.status)) ??
    data.find((item) => !ENDED_STATUSES.has(item.status)) ??
    data[0] ??
    null
  );
}

/**
 * Trae de Stripe el estado actual y lo guarda.
 *
 * El webhook sólo sirve de aviso: su contenido se ignora y se vuelve a leer la
 * suscripción. Así da igual que Stripe repita un evento o los entregue en
 * desorden. `syncedAt` se toma antes de leer y evita que una lectura vieja que
 * termina tarde pise a una más nueva.
 */
export async function syncCustomer(db: PrismaClient, customer: string) {
  const readAt = new Date();
  const subscription = await readSubscription(customer);
  const item = subscription?.items.data[0];

  await db.workspaceBilling.updateMany({
    where: {
      stripeCustomerId: customer,
      OR: [{ syncedAt: null }, { syncedAt: { lt: readAt } }],
    },
    data: {
      syncedAt: readAt,
      stripeSubscriptionId: subscription?.id ?? null,
      stripePriceId: item?.price.id ?? null,
      status: subscription?.status ?? null,
      interval: item?.price.recurring?.interval ?? null,
      currentPeriodEnd: item ? new Date(item.current_period_end * 1000) : null,
      // Cancelar desde el portal puede llegar como bandera o como fecha.
      cancelAtPeriodEnd: Boolean(
        subscription &&
          (subscription.cancel_at_period_end || subscription.cancel_at),
      ),
    },
  });
}

/** Al volver de pagar no se espera al webhook: se pregunta directo. */
export async function syncWorkspace(db: PrismaClient, workspaceId: string) {
  const billing = await db.workspaceBilling.findUnique({
    where: { workspaceId },
    select: { stripeCustomerId: true },
  });
  if (!billing) return { isActive: false };

  await syncCustomer(db, billing.stripeCustomerId);
  const synced = await db.workspaceBilling.findUnique({
    where: { workspaceId },
    select: { status: true },
  });
  return { isActive: isPaidStatus(synced?.status) };
}

/**
 * ¿Hay algo que Stripe vaya a seguir cobrando por este espacio? Se le pregunta a
 * Stripe: la copia local puede ir atrasada, y al borrar el espacio ya no habría
 * desde dónde cancelar. Si Stripe no responde, falla y no se borra.
 */
export async function hasLiveSubscription(
  db: PrismaClient,
  workspaceId: string,
) {
  const billing = await db.workspaceBilling.findUnique({
    where: { workspaceId },
    select: { stripeCustomerId: true, status: true },
  });
  if (!billing) return false;

  let { status } = billing;
  if (isBillingEnabled) {
    await expireOpenCheckouts(billing.stripeCustomerId);
    const current = await readSubscription(billing.stripeCustomerId);
    status = current?.status ?? null;
  }
  return status !== null && !ENDED_STATUSES.has(status);
}
