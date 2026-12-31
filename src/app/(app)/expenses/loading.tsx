import { ExpensesSkeleton } from "~/components/expenses/expenses-view";
import { LoadingScreen } from "~/components/layout/page";

export default function Loading() {
  return (
    <LoadingScreen>
      <ExpensesSkeleton />
    </LoadingScreen>
  );
}
