"use client";

import { useMemo, useState } from "react";

import { Bar } from "~/components/charts/bklit/bar";
import { BarChart } from "~/components/charts/bklit/bar-chart";
import { BarXAxis } from "~/components/charts/bklit/bar-x-axis";
import { Grid } from "~/components/charts/bklit/grid";
import { YAxis } from "~/components/charts/bklit/y-axis";
import {
  ActivePoint,
  ChartCursor,
  chartMargin,
  ColumnBands,
  GRID_PROPS,
  SOFT_DITHER,
  STACKED_BAR_PROPS,
  useChartMotion,
} from "~/components/charts/chart-kit";
import { useAppSettings } from "~/hooks/use-app-settings";
import { MONTH_NAMES } from "~/lib/format";
import { roundToCents } from "~/lib/income";
import type { IncomeCycle } from "~/lib/reports";
import { cn } from "~/lib/utils";

type IncomeChartProps = {
  cycles: IncomeCycle[];
  /** Separa la parte del neto que es IVA. */
  hasIva: boolean;
  /** Promedio por periodo, como línea de referencia. */
  average: number | null;
  isLoading: boolean;
  /** El periodo que muestra la lista. */
  selected: number;
  onSelect: (index: number) => void;
  onActiveChange: (index: number | null) => void;
  className?: string;
};

export default function IncomeChart({
  cycles,
  hasIva,
  average,
  isLoading,
  selected,
  onSelect,
  onActiveChange,
  className,
}: IncomeChartProps) {
  const { formatAmount, formatCompactAmount } = useAppSettings();
  const motion = useChartMotion();
  const [active, setActive] = useState<number | null>(null);

  const rows = useMemo(
    () =>
      cycles.map(({ month, label, net, iva, isPartial }) => {
        // Con una retención fuera de lo común el neto puede ser menor al IVA.
        const taxed = Math.min(iva, net);
        return {
          month: (MONTH_NAMES[month] ?? "").slice(0, 3),
          name: isPartial ? `${label} (en curso)` : label,
          own: roundToCents(net - taxed),
          iva: taxed,
        };
      }),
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
        stacked
        stackGap={2}
        barGap={0.4}
        aspectRatio="auto"
        margin={chartMargin(
          Math.max(average ?? 0, ...cycles.map(({ net }) => net)),
          formatCompactAmount,
        )}
        className={cn("h-44 touch-pan-y @2xl:h-56", className)}
        accessibility={{
          label: "Ingresos netos por periodo",
          startAt: selected,
          names: hasIva
            ? { own: "Neto sin IVA", iva: "IVA trasladado" }
            : { own: "Ingresos netos" },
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
        <Bar dataKey="own" fill="var(--chart-3)" {...STACKED_BAR_PROPS} />
        {hasIva ? (
          <Bar
            dataKey="iva"
            fill="var(--chart-3)"
            {...STACKED_BAR_PROPS}
            dither={SOFT_DITHER}
          />
        ) : null}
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
