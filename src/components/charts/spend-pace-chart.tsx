"use client";

import { curveMonotoneX } from "d3-shape";
import { useTheme } from "next-themes";
import { useMemo } from "react";

import { Area } from "~/components/charts/bklit/area";
import { AreaChart } from "~/components/charts/bklit/area-chart";
import { Grid } from "~/components/charts/bklit/grid";
import { Line } from "~/components/charts/bklit/line";
import { ChartShaderReveal } from "~/components/charts/bklit/shader-reveal/chart-shader-reveal";
import { XAxis } from "~/components/charts/bklit/x-axis";
import { YAxis } from "~/components/charts/bklit/y-axis";
import {
  ActivePoint,
  ChartCursor,
  chartMargin,
  GRID_PROPS,
  ReferenceLabel,
  REVEAL_PROPS,
} from "~/components/charts/chart-kit";
import { useAppSettings } from "~/hooks/use-app-settings";
import { formatDayTick } from "~/lib/format";
import type { PaceDay } from "~/lib/spend-pace";
import { cn } from "~/lib/utils";

type SpendPaceChartProps = {
  days: PaceDay[];
  /** Línea de presupuesto; `null` si no hay o queda fuera de escala. */
  budget: number | null;
  isLoading: boolean;
  onActiveChange: (index: number | null) => void;
  /** `previous` en `null` cuando no hay nada contra qué comparar. */
  names: { actual: string; previous: string | null };
  className?: string;
};

export default function SpendPaceChart({
  days,
  budget,
  isLoading,
  onActiveChange,
  names,
  className,
}: SpendPaceChartProps) {
  const { resolvedTheme } = useTheme();
  const { formatAmount, formatCompactAmount } = useAppSettings();

  const rows = useMemo(
    () => days.map((day) => (budget ? { ...day, budget } : day)),
    [days, budget],
  );
  const labels = useMemo(
    () => days.map(({ date }) => formatDayTick(date)),
    [days],
  );
  const hasExpected = days.some(({ expected }) => expected !== null);

  return (
    <AreaChart
      data={rows}
      status={isLoading ? "loading" : "ready"}
      margin={{
        ...chartMargin(
          Math.max(
            budget ?? 0,
            ...days.map(({ actual, previous, expected }) =>
              Math.max(actual ?? 0, previous ?? 0, expected ?? 0),
            ),
          ),
          formatCompactAmount,
        ),
        top: 20,
        right: 8,
      }}
      className={cn("h-44 @2xl:h-64", className)}
      style={{ aspectRatio: "auto", touchAction: "pan-y" }}
      accessibility={{
        label: "Gasto acumulado por día",
        names: {
          actual: names.actual,
          previous: names.previous ?? "",
          expected: "Previsto",
          budget: "Presupuesto",
        },
        rowLabel: "Día",
        formatValue: formatAmount,
        formatRow: (value) => formatDayTick(value as Date),
      }}
      {...REVEAL_PROPS}
    >
      <Grid {...GRID_PROPS} />
      {names.previous ? (
        <Line
          dataKey="previous"
          stroke="var(--chart-4)"
          strokeWidth={1.5}
          curve={curveMonotoneX}
          fadeEdges={false}
          showHighlight={false}
        />
      ) : null}
      {budget ? (
        <Line
          dataKey="budget"
          stroke="var(--muted-foreground)"
          strokeWidth={1.5}
          strokeDasharray="6 4"
          curve={curveMonotoneX}
          fadeEdges={false}
          showHighlight={false}
        />
      ) : null}
      {hasExpected ? (
        <Line
          dataKey="expected"
          stroke="var(--chart-1)"
          strokeWidth={2}
          strokeDasharray="2 5"
          curve={curveMonotoneX}
          fadeEdges={false}
          showHighlight={false}
        />
      ) : null}
      <Area
        dataKey="actual"
        fill="var(--chart-1)"
        fillOpacity={0.16}
        stroke="var(--chart-1)"
        strokeWidth={2}
        curve={curveMonotoneX}
        showHighlight={false}
      />
      {budget ? (
        <ReferenceLabel value={budget}>
          {`Presupuesto ${formatAmount(budget)}`}
        </ReferenceLabel>
      ) : null}
      <XAxis numTicks={5} labels={labels} hoverEffect="fade" alignEdges />
      <YAxis numTicks={4} formatValue={formatCompactAmount} />
      <ChartCursor
        dateLabels={labels}
        dotColor={(_point, line) =>
          line.dataKey === "budget" ? "transparent" : line.stroke
        }
      />
      <ChartShaderReveal
        palette="series"
        blend={resolvedTheme === "dark" ? "plus-lighter" : "normal"}
        intensity={resolvedTheme === "dark" ? 0.5 : 0.4}
        hover={false}
      />
      <ActivePoint onChange={onActiveChange} />
    </AreaChart>
  );
}
