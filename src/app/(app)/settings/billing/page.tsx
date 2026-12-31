import type { Metadata } from "next";

import { Billing } from "~/components/settings/billing";
import { buildRouteMetadata } from "~/lib/seo";
import { api, HydrateClient } from "~/trpc/server";

export const metadata: Metadata = buildRouteMetadata({
  title: "Plan",
  description: "Prueba, suscripción y pagos del espacio.",
  path: "/settings/billing",
});

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ pago?: string }>;
}) {
  const [{ pago }] = await Promise.all([
    searchParams,
    api.useBilling.getOverview.prefetch(),
  ]);

  return (
    <HydrateClient>
      <Billing isBackFromCheckout={pago === "listo"} />
    </HydrateClient>
  );
}
