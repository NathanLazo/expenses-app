"use client";

import { curveMonotoneX } from "d3-shape";
import { useMemo } from "react";

import { Area } from "~/components/charts/bklit/area";
import { AreaChart } from "~/components/charts/bklit/area-chart";
import { Grid } from "~/components/charts/bklit/grid";
import { Line } from "~/components/charts/bklit/line";
import { XAxis } from "~/components/charts/bklit/x-axis";
import { YAxis } from "~/components/charts/bklit/y-axis";
import {
  ActivePoint,
  ChartCursor,
  chartMargin,
  GRID_PROPS,
  ReferenceLabel,
  useChartMotion,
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
  const { formatAmount, formatCompactAmount } = useAppSettings();
  const motion = useChartMotion();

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
      // Al llegar los datos se monta de nuevo: si no, la librería termina antes
      // su animación de espera y los esconde hasta tres segundos más.
      key={isLoading ? "espera" : "datos"}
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
        startAt: days.filter(({ actual }) => actual !== null).length - 1,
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
      {...motion}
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
      <ActivePoint onChange={onActiveChange} />
    </AreaChart>
  );
}
