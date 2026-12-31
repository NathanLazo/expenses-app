"use client";

import { useMemo } from "react";

import { Bar } from "~/components/charts/bklit/bar";
import { BarChart } from "~/components/charts/bklit/bar-chart";
import { BarXAxis } from "~/components/charts/bklit/bar-x-axis";
import { Grid } from "~/components/charts/bklit/grid";
import {
  GRID_PROPS,
  STACKED_BAR_PROPS,
  STILL_PROPS,
} from "~/components/charts/chart-kit";
import { useAppSettings } from "~/hooks/use-app-settings";
import { MONTH_NAMES } from "~/lib/format";
import { roundToCents } from "~/lib/income";

export type LimitChartCycle = {
  month: number;
  label: string;
  total: number;
};

/** Lo gastado en cada periodo contra un límite. Lo que lo rebasa va en rojo y se
 *  recalcula mientras se escribe el límite. */
export default function LimitChart({
  cycles,
  limit,
  color,
}: {
  cycles: LimitChartCycle[];
  limit: number | null;
  color: string;
}) {
  const { formatAmount } = useAppSettings();

  const rows = useMemo(
    () =>
      cycles.map(({ month, label, total }) => {
        const within = limit === null ? total : Math.min(total, limit);
        return {
          month: (MONTH_NAMES[month] ?? "").slice(0, 3),
          name: label,
          within,
          over: roundToCents(total - within),
        };
      }),
    [cycles, limit],
  );
  const highest = Math.max(...cycles.map(({ total }) => total), limit ?? 0, 1);

  return (
    <BarChart
      data={rows}
      xDataKey="month"
      stacked
      stackGap={2}
      barGap={0.5}
      aspectRatio="auto"
      valueDomain={[0, highest * 1.12]}
      margin={{ top: 8, right: 0, bottom: 28, left: 0 }}
      className="h-28"
      accessibility={{
        label: "Gasto de la categoría por periodo",
        startAt: cycles.length - 1,
        names: { within: "Dentro del límite", over: "Por encima" },
        rowKey: "name",
        rowLabel: "Periodo",
        formatValue: formatAmount,
      }}
      {...STILL_PROPS}
    >
      <Grid
        {...GRID_PROPS}
        numTicksRows={2}
        highlightRowValues={limit === null ? undefined : [limit]}
        highlightRowStroke="var(--foreground)"
        highlightRowStrokeWidth={1.5}
        highlightRowStrokeDasharray="6 4"
      />
      <Bar dataKey="within" fill={color} {...STACKED_BAR_PROPS} />
      <Bar dataKey="over" fill="var(--destructive)" {...STACKED_BAR_PROPS} />
      <BarXAxis tickerHalfWidth={0} />
    </BarChart>
  );
}
