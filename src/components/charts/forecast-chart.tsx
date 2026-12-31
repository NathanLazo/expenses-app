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
  GRID_PROPS,
  SOFT_DITHER,
  STACKED_BAR_PROPS,
  useChartMotion,
} from "~/components/charts/chart-kit";
import { useAppSettings } from "~/hooks/use-app-settings";
import { MONTH_NAMES } from "~/lib/format";
import type { ChargeMonth } from "~/lib/subscriptions";
import { cn } from "~/lib/utils";

type ForecastChartProps = {
  months: ChargeMonth[];
  /** Promedio mensual, como línea de referencia. */
  average: number;
  isLoading: boolean;
  /** Mes abierto en el calendario. */
  selected: number;
  onSelect: (index: number) => void;
  onActiveChange: (index: number | null) => void;
  className?: string;
};

export default function ForecastChart({
  months,
  average,
  isLoading,
  selected,
  onSelect,
  onActiveChange,
  className,
}: ForecastChartProps) {
  const { formatAmount, formatCompactAmount } = useAppSettings();
  const motion = useChartMotion();
  const [active, setActive] = useState<number | null>(null);

  const rows = useMemo(
    () =>
      months.map(({ month, year, charged, pending }, index) => ({
        month: (MONTH_NAMES[month] ?? "").slice(0, 3),
        name: `${MONTH_NAMES[month]} ${year}`,
        charged,
        pending,
        color: index === selected ? "var(--chart-1)" : "var(--chart-3)",
      })),
    [months, selected],
  );

  return (
    // El clic es un atajo del puntero: el calendario tiene sus propios botones
    // para cambiar de mes con el teclado.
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
        barGap={0.35}
        aspectRatio="auto"
        margin={chartMargin(
          Math.max(
            average,
            ...months.map(({ charged, pending }) => charged + pending),
          ),
          formatCompactAmount,
        )}
        className={cn("h-44 touch-pan-y @2xl:h-56", className)}
        accessibility={{
          label: "Cobros por mes, próximos 12 meses",
          startAt: selected,
          names: { charged: "Cobrado", pending: "Por cobrar" },
          rowLabel: "Mes",
          formatValue: formatAmount,
        }}
        {...motion}
      >
        <Grid
          {...GRID_PROPS}
          highlightRowValues={average > 0 ? [average] : undefined}
          highlightRowStroke="var(--muted-foreground)"
          highlightRowStrokeWidth={1.5}
          highlightRowStrokeDasharray="6 4"
        />
        <Bar
          dataKey="charged"
          fill="var(--chart-1)"
          colorKey="color"
          {...STACKED_BAR_PROPS}
        />
        <Bar
          dataKey="pending"
          fill="var(--chart-1)"
          colorKey="color"
          {...STACKED_BAR_PROPS}
          dither={SOFT_DITHER}
        />
        <BarXAxis maxLabels={{ base: 6, sm: 12 }} tickerHalfWidth={0} />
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
