import type { WorkspaceAccess } from "~/lib/plan";
import { isBillingEnabled, isPlatformOwner } from "./config";

/**
 * `past_due` conserva el acceso: Stripe sigue reintentando el cobro durante
 * días, y una tarjeta vencida no debería dejar a nadie sin registrar gastos.
 * Cuando se rinde, la suscripción pasa a `canceled` o `unpaid` y ahí sí se
 * bloquea.
 */
const PAID_STATUSES = new Set(["active", "trialing", "past_due"]);

export const isPaidStatus = (status: string | null | undefined) =>
  Boolean(status && PAID_STATUSES.has(status));

/**
 * El acceso se calcula en cada petición y no se guarda: así un pago, un
 * vencimiento o un cambio en la lista de exentos surten efecto de inmediato.
 */
export function resolveAccess(
  owner: {
    email: string;
    isPlatformOwner: boolean;
    trialEndsAt: Date | null;
  },
  subscriptionStatus: string | null | undefined,
  now = new Date(),
): WorkspaceAccess {
  const { trialEndsAt } = owner;
  const grant = (reason: WorkspaceAccess["reason"]): WorkspaceAccess => ({
    canWrite: true,
    reason,
    trialEndsAt,
  });

  if (isPlatformOwner(owner)) return grant("EXEMPT");
  if (!isBillingEnabled) return grant("BILLING_OFF");
  if (isPaidStatus(subscriptionStatus)) return grant("SUBSCRIBED");
  if (trialEndsAt && trialEndsAt > now) return grant("TRIAL");

  return { canWrite: false, reason: "EXPIRED", trialEndsAt };
}
