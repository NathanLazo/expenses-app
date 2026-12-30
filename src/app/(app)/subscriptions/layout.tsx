import type { Metadata } from "next";

import { buildRouteMetadata } from "~/lib/seo";

export const metadata: Metadata = buildRouteMetadata({
  title: "Suscripciones",
  description:
    "Tus cobros recurrentes, cuándo llega cada uno y avisos en Google Calendar.",
  path: "/subscriptions",
});

export default function SubscriptionsLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
