import { Incomes } from "~/components/income/income-view";
import { currentCycle } from "~/lib/cycles";
import { INCOME_PERIODS } from "~/lib/income";
import { api, HydrateClient, readSettings } from "~/trpc/server";

export default async function IncomePage() {
  const settings = await readSettings();

  // Sin zona guardada, el periodo sale del reloj del navegador.
  if (settings?.timeZone) {
    const { from, to } = currentCycle(settings.cycleStartDay, settings);
    await Promise.all([
      api.useIncomes.getAll.prefetch({ from, to }),
      api.useAnalytics.getIncomeHistory.prefetch({ count: INCOME_PERIODS }),
      api.useClients.getAll.prefetch(),
    ]);
  }

  return (
    <HydrateClient>
      <Incomes />
    </HydrateClient>
  );
}
