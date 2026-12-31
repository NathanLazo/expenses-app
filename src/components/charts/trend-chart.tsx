"use client";

import { useMemo, useState } from "react";

import { Bar } from "~/components/charts/bklit/bar";
import { BarChart } from "~/components/charts/bklit/bar-chart";
import { BarXAxis } from "~/components/charts/bklit/bar-x-axis";
import { Grid } from "~/components/charts/bklit/grid";
import { YAxis } from "~/components/charts/bklit/y-axis";
import {
  ActivePoint,
  BAR_PROPS,
  ChartCursor,
  chartMargin,
  ColumnBands,
  GRID_PROPS,
  useChartMotion,
} from "~/components/charts/chart-kit";
import { useAppSettings } from "~/hooks/use-app-settings";
import type { TrendPoint } from "~/lib/api-types";
import { MONTH_NAMES } from "~/lib/format";
import { cn } from "~/lib/utils";

/** Lo que se dibuja de cada ciclo. */
export type TrendColumn = Pick<TrendPoint, "month" | "label" | "isPartial"> & {
  income: { net: number };
  expenses: { total: number };
};

type TrendChartProps = {
  cycles: TrendColumn[];
  /** Gasto promedio, como línea de referencia. */
  average: number | null;
  isLoading: boolean;
  /** El periodo que muestra el resto de la página. */
  selected: number;
  onSelect: (index: number) => void;
  onActiveChange: (index: number | null) => void;
  className?: string;
};

export default function TrendChart({
  cycles,
  average,
  isLoading,
  selected,
  onSelect,
  onActiveChange,
  className,
}: TrendChartProps) {
  const { formatAmount, formatCompactAmount } = useAppSettings();
  const motion = useChartMotion();
  const [active, setActive] = useState<number | null>(null);

  const rows = useMemo(
    () =>
      cycles.map(({ month, label, income, expenses, isPartial }) => ({
        month: (MONTH_NAMES[month] ?? "").slice(0, 3),
        name: isPartial ? `${label} (en curso)` : label,
        income: income.net,
        spent: expenses.total,
      })),
    [cycles],
  );

  return (
    // El clic es un atajo del puntero: con el teclado, el periodo se cambia
    // desde el encabezado.
    <div
      className={cn(active !== null && "cursor-pointer")}
      onClick={() => active !== null && onSelect(active)}
    >
      <BarChart
        data={rows}
        status={isLoading ? "loading" : "ready"}
        xDataKey="month"
        // Con pocos periodos, más aire: una barra gruesa no dice más.
        barGap={cycles.length > 6 ? 0.36 : 0.6}
        aspectRatio="auto"
        margin={chartMargin(
          Math.max(
            average ?? 0,
            ...cycles.map(({ income, expenses }) =>
              Math.max(income.net, expenses.total),
            ),
          ),
          formatCompactAmount,
        )}
        className={cn("h-44 touch-pan-y @2xl:h-64", className)}
        accessibility={{
          label: "Ingresos y gastos por periodo",
          startAt: selected,
          names: { income: "Ingresos netos", spent: "Gastos" },
          rowKey: "name",
          rowLabel: "Periodo",
          formatValue: formatAmount,
        }}
        {...motion}
      >
        <Grid
          {...GRID_PROPS}
          highlightRowValues={average ? [average] : undefined}
          highlightRowStroke="var(--muted-foreground)"
          highlightRowStrokeWidth={1.5}
          highlightRowStrokeDasharray="6 4"
        />
        <ColumnBands isMarked={(index) => index === selected} hasLabel />
        <Bar
          dataKey="income"
          fill="var(--chart-3)"
          groupGap={2}
          {...BAR_PROPS}
        />
        <Bar
          dataKey="spent"
          fill="var(--chart-1)"
          groupGap={2}
          {...BAR_PROPS}
        />
        <BarXAxis
          maxLabels={{ base: 6, sm: 12 }}
          anchorIndex={selected}
          tickerHalfWidth={0}
        />
        <YAxis numTicks={4} formatValue={formatCompactAmount} />
        <ChartCursor showDatePill={false} showDots={false} />
        <ActivePoint
          onChange={(index) => {
            setActive(index);
            onActiveChange(index);
          }}
        />
      </BarChart>
    </div>
  );
}
