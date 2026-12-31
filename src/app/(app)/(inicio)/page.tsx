import type { Metadata } from "next";

import { Dashboard } from "~/components/dashboard/dashboard";
import { buildCycleSeries } from "~/lib/cycles";
import { buildRouteMetadata } from "~/lib/seo";
import { api, HydrateClient } from "~/trpc/server";

export const metadata: Metadata = {
  ...buildRouteMetadata({
    title: "Inicio",
    description:
      "Resumen mensual de tus gastos: total gastado, número de transacciones y distribución por categoría.",
    path: "/",
  }),
  // La plantilla del layout raíz no aplica al segmento donde se define,
  // por eso el título de la portada se fija de forma absoluta.
  title: { absolute: "Zen Expenses - Inicio" },
};

export default async function HomePage() {
  const { result: settings } = await api.useSettings.get();

  // Sin zona guardada, el periodo sale del reloj del navegador y no se puede
  // adelantar la consulta desde aquí.
  if (settings?.timeZone) {
    const [previous, current] = buildCycleSeries(settings.cycleStartDay, {
      count: 2,
      timeZone: settings.timeZone,
    });
    if (previous && current) {
      // Se espera a propósito: mientras tanto se ve `loading.tsx`. Mandarla sin
      // esperar haría que el navegador hidratara con datos que el HTML no tenía.
      await api.useAnalytics.getOverview.prefetch({
        from: current.from,
        to: current.to,
        previousFrom: previous.from,
      });
    }
  }

  return (
    <HydrateClient>
      <Dashboard />
    </HydrateClient>
  );
}
