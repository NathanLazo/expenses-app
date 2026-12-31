"use client";

import { keepPreviousData } from "@tanstack/react-query";
import { Plus, Tags } from "lucide-react";
import { useCallback, useMemo, useState } from "react";

import { useCategoryDialog } from "~/components/categories/category-dialog-provider";
import { CategoryList } from "~/components/categories/category-list";
import { LimitsPanel } from "~/components/categories/limits-panel";
import {
  type LimitFields,
  useLimitEditing,
} from "~/components/categories/use-limit-editing";
import { EmptyState } from "~/components/common/empty-state";
import { ErrorState } from "~/components/common/error-state";
import { Page } from "~/components/layout/page";
import { usePeriod } from "~/components/providers/period-provider";
import { Button } from "~/components/ui/button";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import {
  type CategoryHistory,
  type CategoryWithStats,
  hasFailed,
} from "~/lib/api-types";
import { seriesAnchor } from "~/lib/cycles";
import { averageByCategory, CATEGORY_PERIODS } from "~/lib/reports";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";

const KEEP = { placeholderData: keepPreviousData } as const;

export function Categories() {
  const period = usePeriod();
  const { from, to } = period;

  const categories = api.useCategories.getAll.useQuery({ from, to }, KEEP);
  const history = api.useAnalytics.getCategoryHistory.useQuery(
    { count: CATEGORY_PERIODS, anchor: seriesAnchor(period, CATEGORY_PERIODS) },
    KEEP,
  );

  const saved = categories.data?.result ?? null;
  // Por gasto y no por límite: escribir uno no debe mover las filas.
  const sorted = useMemo(
    () =>
      saved &&
      [...saved].sort(
        (a, b) => b.spent - a.spent || a.name.localeCompare(b.name, "es"),
      ),
    [saved],
  );
  // Vive junto a la consulta: al guardar, el valor nuevo y el fin de la edición
  // se pintan juntos.
  const { categories: shown, ...limits } = useLimitEditing(sorted);

  return (
    <CategoriesView
      categories={shown}
      limits={limits}
      // El promedio es un apoyo: si falla, la pantalla sirve igual sin él.
      history={history.data?.result ?? null}
      isStale={categories.isPlaceholderData}
      onRetry={
        hasFailed(categories) ? () => void categories.refetch() : undefined
      }
    />
  );
}

/** Misma pantalla sin datos: se ve mientras el servidor trae la lista. */
export const CategoriesSkeleton = () => (
  <CategoriesView categories={null} history={null} />
);

function CategoriesView({
  categories,
  limits,
  history,
  isStale = false,
  onRetry,
}: {
  /** `null` mientras cargan. */
  categories: CategoryWithStats[] | null;
  limits?: LimitFields;
  history: CategoryHistory | null;
  isStale?: boolean;
  /** Presente cuando algo falló. */
  onRetry?: () => void;
}) {
  const { canWrite } = useWorkspace();
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const averages = useMemo(() => averageByCategory(history ?? []), [history]);

  const { openCreate, openEdit, requestDelete } = useCategoryDialog();
  const edit = useCallback(
    (category: CategoryWithStats) => openEdit(category, history),
    [openEdit, history],
  );

  const isEmpty = categories?.length === 0;

  return (
    <Page
      title="Categorías"
      hasPeriod
      action={{ label: "Nueva categoría", onSelect: openCreate }}
      className="gap-4"
    >
      {onRetry ? (
        <div className="surface">
          <ErrorState onRetry={onRetry} />
        </div>
      ) : (
        <div
          aria-busy={isStale}
          className={cn(
            "flex flex-1 flex-col gap-4 transition-opacity duration-150",
            isStale && "opacity-60",
          )}
        >
          {isEmpty ? null : (
            <LimitsPanel
              categories={categories}
              hoveredId={hoveredId}
              editingId={limits?.editing?.id ?? null}
              onHover={setHoveredId}
            />
          )}

          <section
            aria-label="Lista de categorías"
            className="surface overflow-clip"
          >
            {isEmpty ? (
              <EmptyState
                icon={Tags}
                title="Sin categorías"
                description={
                  canWrite
                    ? "Crea la primera para clasificar tus gastos y ponerles un límite."
                    : undefined
                }
                action={
                  canWrite ? (
                    <Button size="sm" variant="outline" onClick={openCreate}>
                      <Plus />
                      Nueva categoría
                    </Button>
                  ) : null
                }
              />
            ) : (
              <CategoryList
                categories={categories}
                averages={averages}
                activeId={hoveredId}
                onEdit={edit}
                onDelete={requestDelete}
                limits={limits}
              />
            )}
          </section>
        </div>
      )}
    </Page>
  );
}
