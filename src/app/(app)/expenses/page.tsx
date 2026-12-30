import { Expenses } from "~/components/expenses/expenses-view";
import { currentCycle } from "~/lib/cycles";
import { api, HydrateClient } from "~/trpc/server";

export default async function ExpensesPage() {
  const { result: settings } = await api.useSettings.get();

  // Sin zona guardada, el periodo sale del reloj del navegador.
  if (settings?.timeZone) {
    const { from, to } = currentCycle(settings.cycleStartDay, settings);
    await Promise.all([
      api.useExpenses.getAll.prefetch({ from, to }),
      api.useRecurring.getPending.prefetch({ to }),
    ]);
  }

  return (
    <HydrateClient>
      <Expenses />
    </HydrateClient>
  );
}
