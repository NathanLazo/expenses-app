import { Subscriptions } from "~/components/subscriptions/subscriptions-view";
import { api, HydrateClient, readSettings } from "~/trpc/server";

export default async function SubscriptionsPage() {
  const settings = await readSettings();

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
