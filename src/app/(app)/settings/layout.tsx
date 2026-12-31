import type { Metadata } from "next";

import { SettingsShell } from "~/components/settings/settings-shell";
import { buildRouteMetadata } from "~/lib/seo";

export const metadata: Metadata = buildRouteMetadata({
  title: "Configuración",
  description: "Moneda, periodo, presupuesto, personas y plan del espacio.",
  path: "/settings",
});

export default function SettingsLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <SettingsShell>{children}</SettingsShell>;
}
