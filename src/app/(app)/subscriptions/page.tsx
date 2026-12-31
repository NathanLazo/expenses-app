import { Subscriptions } from "~/components/subscriptions/subscriptions-view";
import { api, HydrateClient } from "~/trpc/server";

export default async function SubscriptionsPage() {
  const { result: settings } = await api.useSettings.get();

  // Sin zona guardada, "hoy" sale del reloj del navegador.
  if (settings?.timeZone) {
    await Promise.all([
      api.useRecurring.getAll.prefetch(),
      api.useCalendar.getStatus.prefetch(),
    ]);
  }

  return (
    <HydrateClient>
      <Subscriptions />
    </HydrateClient>
  );
}
