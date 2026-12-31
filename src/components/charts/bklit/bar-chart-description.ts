import type { LineConfig } from "./chart-context";
import {
  type ChartDescription,
  type ChartRow,
  type ChartText,
  describeAxisChart,
} from "./chart-description";

/** Recortada del original: aquí no hay cascadas, cajas ni violines. */
export function describeBarChart(
  {
    data,
    lines,
    xDataKey,
  }: {
    data: readonly ChartRow[];
    lines: readonly LineConfig[];
    xDataKey: string;
  },
  text: ChartText,
): ChartDescription {
  return describeAxisChart(
    { data, kind: "Gráfica de barras", lines, xDataKey },
    text,
  );
}
