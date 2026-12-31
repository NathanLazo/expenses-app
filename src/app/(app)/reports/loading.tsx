import { LoadingScreen } from "~/components/layout/page";
import { ReportsSkeleton } from "~/components/reports/reports-view";

export default function Loading() {
  return (
    <LoadingScreen>
      <ReportsSkeleton />
    </LoadingScreen>
  );
}
