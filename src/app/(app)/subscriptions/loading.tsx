import { LoadingScreen } from "~/components/layout/page";
import { SubscriptionsSkeleton } from "~/components/subscriptions/subscriptions-view";

export default function Loading() {
  return (
    <LoadingScreen>
      <SubscriptionsSkeleton />
    </LoadingScreen>
  );
}
