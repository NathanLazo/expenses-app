import { CategoriesSkeleton } from "~/components/categories/categories-view";
import { LoadingScreen } from "~/components/layout/page";

export default function Loading() {
  return (
    <LoadingScreen>
      <CategoriesSkeleton />
    </LoadingScreen>
  );
}
