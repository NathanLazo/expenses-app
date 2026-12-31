import { IncomesSkeleton } from "~/components/income/income-view";
import { LoadingScreen } from "~/components/layout/page";

export default function Loading() {
  return (
    <LoadingScreen>
      <IncomesSkeleton />
    </LoadingScreen>
  );
}
