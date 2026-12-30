"use client";

import { useEffect } from "react";

import {
  selectTooltipData,
  useChartHoverSelector,
  useChartStable,
  useYScale,
} from "~/components/charts/bklit/chart-context";
import {
  ChartTooltip,
  type ChartTooltipProps,
} from "~/components/charts/bklit/tooltip";
import { cn } from "~/lib/utils";

/** Piezas comunes a todas las gráficas: mismo trazo, misma retícula, mismo
 *  cursor. Las gráficas en sí son de bklit y viven en `./bklit`. */

export const GRID_PROPS = {
  numTicksRows: 4,
  strokeDasharray: "0",
  fadeHorizontal: false,
} as const;

/** Entra de izquierda a derecha una sola vez. */
export const REVEAL_PROPS = {
  animationDuration: 900,
  animationEasing: "cubic-bezier(0.77, 0, 0.175, 1)",
} as const;

export const DATE_PILL_CLASS =
  "rounded-sm bg-foreground px-2 py-0.5 text-xs text-background shadow-none dark:bg-foreground dark:text-background";

/**
 * Cursor sin recuadro: la lectura sale en la leyenda y en la cifra grande, que
 * ya están a la vista y no tapan la gráfica ni quedan debajo del dedo.
 */
export function ChartCursor(props: ChartTooltipProps) {
  return (
    <ChartTooltip
      content={() => null}
      panelStyle={{ display: "none" }}
      datePillClassName={DATE_PILL_CLASS}
      dotSize={4}
      indicatorFadeEdges="none"
      {...props}
    />
  );
}

/** Avisa qué punto se está señalando, con el puntero o con el teclado. */
export function ActivePoint({
  onChange,
}: {
  onChange: (index: number | null) => void;
}) {
  const index = useChartHoverSelector(
    (hover) => selectTooltipData(hover)?.index ?? null,
  );

  useEffect(() => {
    onChange(index);
  }, [index, onChange]);

  return null;
}

/** Nombre de una línea de referencia, encima de su extremo izquierdo: ahí los
 *  acumulados van bajos y no hay con qué chocar. */
export function ReferenceLabel({
  value,
  children,
}: {
  value: number;
  children: string;
}) {
  const { innerWidth } = useChartStable();
  const yScale = useYScale();
  if (innerWidth <= 0) return null;

  return (
    <text
      x={0}
      y={(yScale(value) ?? 0) - 6}
      className="fill-muted-foreground text-xs"
    >
      {children}
    </text>
  );
}

export type LegendItem = {
  label: string;
  color: string;
  /** `line` trazo continuo, `dashed` punteado, `bar` relleno, `dither` relleno
   *  de puntos. */
  mark?: "line" | "dashed" | "bar" | "dither";
  value?: React.ReactNode;
};

export function ChartLegend({
  items,
  className,
}: {
  items: LegendItem[];
  className?: string;
}) {
  return (
    <ul
      className={cn(
        "text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs",
        className,
      )}
    >
      {items.map(({ label, color, mark = "line", value }) => (
        <li key={label} className="flex items-center gap-1.5 whitespace-nowrap">
          <LegendMark color={color} mark={mark} />
          {label}
          {value !== undefined ? (
            <span className="text-foreground font-medium tabular-nums">
              {value}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function LegendMark({
  color,
  mark,
}: {
  color: string;
  mark: NonNullable<LegendItem["mark"]>;
}) {
  if (mark === "bar" || mark === "dither") {
    return (
      <span
        aria-hidden
        className="size-2 rounded-[2px]"
        style={
          mark === "bar"
            ? { backgroundColor: color }
            : {
                // Mismo tablero de puntos que rellena las barras.
                backgroundColor: `color-mix(in oklch, ${color} 14%, transparent)`,
                backgroundImage: `conic-gradient(${color} 25%, transparent 0 50%, ${color} 0 75%, transparent 0)`,
                backgroundSize: "4px 4px",
              }
        }
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        "w-3.5 border-t-2",
        mark === "dashed" ? "border-dashed" : "border-solid",
      )}
      style={{ borderColor: color }}
    />
  );
}
