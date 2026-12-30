import Link from "next/link";

import { CategoryIcon } from "~/components/common/category-icon";
import { useAppSettings } from "~/hooks/use-app-settings";
import { cn } from "~/lib/utils";

export type CategoryBar = {
  id: string;
  name: string;
  icon: string;
  color: string;
  total: number;
  budget: number | null;
};

/**
 * Categorías ordenadas por gasto. Todas comparten una sola escala, presupuesto
 * incluido, así que el largo de una barra se puede comparar con el de cualquier
 * otra. La marca vertical es el presupuesto.
 */
export function CategoryBars({ categories }: { categories: CategoryBar[] }) {
  const { formatAmount } = useAppSettings();
  const scale = Math.max(
    ...categories.map(({ total, budget }) => Math.max(total, budget ?? 0)),
    1,
  );

  return (
    <ul>
      {categories.map(({ id, name, icon, color, total, budget }) => {
        const excess = budget !== null ? total - budget : 0;
        const isOver = excess > 0;

        return (
          <li key={id}>
            <Link
              href={`/expenses?categoria=${id}`}
              className="hover:bg-accent/50 focus-visible:ring-ring/50 grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2 transition-colors duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
            >
              <CategoryIcon icon={icon} color={color} size="sm" />
              <span className="min-w-0 space-y-1.5">
                <span className="text-ui block truncate font-medium">
                  {name}
                </span>
                <span aria-hidden className="relative block h-2">
                  <span
                    className="absolute inset-y-0.5 left-0 rounded-r-full"
                    style={{
                      width: `${(Math.min(total, budget ?? total) / scale) * 100}%`,
                      backgroundColor: color,
                    }}
                  />
                  {isOver && budget !== null ? (
                    <span
                      className="bg-destructive absolute inset-y-0.5 rounded-r-full"
                      style={{
                        left: `calc(${(budget / scale) * 100}% + 2px)`,
                        width: `calc(${(excess / scale) * 100}% - 2px)`,
                      }}
                    />
                  ) : null}
                  {budget !== null ? (
                    <span
                      className="bg-foreground absolute inset-y-0 w-0.5 -translate-x-1/2"
                      style={{ left: `${(budget / scale) * 100}%` }}
                    />
                  ) : null}
                </span>
              </span>
              <span className="text-right tabular-nums">
                <span className="text-ui block font-medium">
                  {formatAmount(total)}
                </span>
                <span
                  className={cn(
                    "block text-xs",
                    isOver ? "text-destructive" : "text-muted-foreground",
                  )}
                >
                  {budget === null
                    ? "Sin límite"
                    : isOver
                      ? `${formatAmount(excess)} de más`
                      : `de ${formatAmount(budget)}`}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
