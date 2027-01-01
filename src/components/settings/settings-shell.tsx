"use client";

import { usePathname } from "next/navigation";

import { SegmentedNav } from "~/components/common/segmented-control";
import { Page } from "~/components/layout/page";

const BILLING = "/settings/billing";

const SECTIONS = [
  { href: "/settings", label: "General" },
  { href: "/settings/members", label: "Personas" },
  { href: BILLING, label: "Plan" },
  { href: "/settings/account", label: "Cuenta" },
] as const;

/** Vive en el layout para que el indicador se deslice al cambiar de sección. */
export function SettingsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <Page
      title="Configuración"
      isNarrow
      hidesPlanNotice={pathname === BILLING}
      className="gap-4"
    >
      <SegmentedNav
        label="Secciones de configuración"
        items={SECTIONS}
        current={pathname}
        className="grid shrink-0 md:inline-grid md:self-start"
      />
      {children}
    </Page>
  );
}
