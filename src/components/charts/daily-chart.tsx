"use client";

import { useMemo } from "react";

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
  STACKED_BAR_PROPS,
  useChartMotion,
} from "~/components/charts/chart-kit";
import { useAppSettings } from "~/hooks/use-app-settings";
import { formatDayTick } from "~/lib/format";
import type { SpendDay } from "~/lib/reports";
import { cn } from "~/lib/utils";

type DailyChartProps = {
  days: SpendDay[];
  /** Apila los cobros recurrentes sobre el gasto variable. */
  hasRecurring: boolean;
  average: number;
  isLoading: boolean;
  onActiveChange: (index: number | null) => void;
  className?: string;
};

export default function DailyChart({
  days,
  hasRecurring,
  average,
  isLoading,
  onActiveChange,
  className,
}: DailyChartProps) {
  const { formatAmount, formatCompactAmount } = useAppSettings();
  const motion = useChartMotion();

  const rows = useMemo(
    () =>
      days.map(({ date, variable, recurring }) => ({
        day: formatDayTick(date),
        variable,
        ...(hasRecurring ? { recurring } : null),
      })),
    [days, hasRecurring],
  );

  return (
    <BarChart
      data={rows}
      status={isLoading ? "loading" : "ready"}
      xDataKey="day"
      stacked
      stackGap={2}
      barGap={0.3}
      aspectRatio="auto"
      margin={chartMargin(
        Math.max(
          average,
          ...days.map(
            ({ variable, recurring }) =>
              variable + (hasRecurring ? recurring : 0),
          ),
        ),
        formatCompactAmount,
      )}
      className={cn("h-44 touch-pan-y @2xl:h-56", className)}
      accessibility={{
        label: "Gasto por día",
        startAt: days.filter(({ isFuture }) => !isFuture).length - 1,
        names: { variable: "Variable", recurring: "Recurrente" },
        rowLabel: "Día",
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
      <ColumnBands isMarked={(index) => days[index]?.isWeekend ?? false} />
      <Bar
        dataKey="variable"
        fill="var(--chart-1)"
        {...STACKED_BAR_PROPS}
        lineCap={3}
      />
      {hasRecurring ? (
        <Bar
          dataKey="recurring"
          fill="var(--chart-3)"
          {...STACKED_BAR_PROPS}
          lineCap={3}
        />
      ) : null}
      <BarXAxis maxLabels={{ base: 5, sm: 8 }} tickerHalfWidth={0} />
      <YAxis numTicks={4} formatValue={formatCompactAmount} />
      <ChartCursor showDatePill={false} showDots={false} />
      <ActivePoint onChange={onActiveChange} />
    </BarChart>
  );
}
