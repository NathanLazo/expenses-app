import { BarRow } from "~/components/charts/bar-row";
import { useAppSettings } from "~/hooks/use-app-settings";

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
export function CategoryBars({
  categories,
  isStatic = false,
  onOpen,
}: {
  categories: CategoryBar[];
  /** Las filas no llevan a los gastos de la categoría. */
  isStatic?: boolean;
  onOpen?: () => void;
}) {
  const { formatAmount } = useAppSettings();
  const scale = Math.max(
    ...categories.map(({ total, budget }) => Math.max(total, budget ?? 0)),
    1,
  );

  return (
    <ul>
      {categories.map(({ id, name, icon, color, total, budget }) => {
        const excess = budget !== null ? total - budget : 0;

        return (
          <BarRow
            key={id}
            icon={icon}
            color={color}
            name={name}
            value={total}
            reference={budget}
            isLimit
            scale={scale}
            amount={formatAmount(total)}
            note={
              budget === null
                ? "Sin límite"
                : excess > 0
                  ? `${formatAmount(excess)} de más`
                  : `de ${formatAmount(budget)}`
            }
            isNoteBad={excess > 0}
            href={isStatic ? undefined : `/expenses?categoria=${id}`}
            onOpen={onOpen}
          />
        );
      })}
    </ul>
  );
}
