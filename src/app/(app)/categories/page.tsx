import { Categories } from "~/components/categories/categories-view";
import { currentCycle } from "~/lib/cycles";
import { CATEGORY_PERIODS } from "~/lib/reports";
import { api, HydrateClient } from "~/trpc/server";

export default async function CategoriesPage() {
  const { result: settings } = await api.useSettings.get();

  // Sin zona guardada, el periodo sale del reloj del navegador.
  if (settings?.timeZone) {
    const { from, to } = currentCycle(settings.cycleStartDay, settings);
    await Promise.all([
      api.useCategories.getAll.prefetch({ from, to }),
      api.useAnalytics.getCategoryHistory.prefetch({ count: CATEGORY_PERIODS }),
    ]);
  }

  return (
    <HydrateClient>
      <Categories />
    </HydrateClient>
  );
}
