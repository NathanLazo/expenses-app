import { Reports } from "~/components/reports/reports-view";
import { buildCycleSeries } from "~/lib/cycles";
import { api, HydrateClient } from "~/trpc/server";

export default async function ReportsPage() {
  const { result: settings } = await api.useSettings.get();

  // Sin zona guardada, el periodo sale del reloj del navegador.
  if (settings?.timeZone) {
    const [previous, current] = buildCycleSeries(settings.cycleStartDay, {
      count: 2,
      timeZone: settings.timeZone,
    });
    if (previous && current) {
      const { from, to } = current;
      await Promise.all([
        api.useAnalytics.getTrend.prefetch({ count: 6 }),
        api.useAnalytics.getOverview.prefetch({
          from,
          to,
          previousFrom: previous.from,
        }),
        api.useAnalytics.getIncomeByClient.prefetch({ from, to }),
        api.useAnalytics.getTaxReserve.prefetch({ from, to }),
      ]);
    }
  }

  return (
    <HydrateClient>
      <Reports />
    </HydrateClient>
  );
}
