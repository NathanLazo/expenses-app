import Link from "next/link";

import { Bullet } from "~/components/charts/bullet";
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
                <Bullet
                  value={total}
                  reference={budget}
                  isLimit
                  scale={scale}
                  color={color}
                />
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
