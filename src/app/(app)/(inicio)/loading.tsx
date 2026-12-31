import { DashboardSkeleton } from "~/components/dashboard/dashboard";
import { LoadingScreen } from "~/components/layout/page";

export default function Loading() {
  return (
    <LoadingScreen>
      <DashboardSkeleton />
    </LoadingScreen>
  );
}
