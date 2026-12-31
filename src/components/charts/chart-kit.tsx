"use client";

import { scaleLinear } from "d3-scale";
import type { Transition } from "motion/react";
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

/**
 * Márgenes de una gráfica con montos en el eje. El izquierdo crece con la cifra
 * más larga: "$ 3000 M" no cabe donde sí cabe "$20 k".
 */
export function chartMargin(
  highest: number,
  formatTick: (value: number) => string,
) {
  const ticks = scaleLinear([0, highest * 1.1], [0, 1])
    .nice()
    .ticks(GRID_PROPS.numTicksRows);
  const longest = Math.max(...ticks.map((tick) => formatTick(tick).length), 0);

  return {
    top: 16,
    right: 16,
    bottom: 32,
    left: Math.max(48, longest * 7 + 10),
  };
}

const REVEAL_MS = 600;

/** Entra de izquierda a derecha una sola vez. Con `--ease-out` los datos están a
 *  la vista casi desde el primer cuadro. */
export const REVEAL_PROPS = {
  animationDuration: REVEAL_MS,
  enterTransition: {
    type: "tween",
    duration: REVEAL_MS / 1000,
    ease: [0.23, 1, 0.32, 1],
  },
} satisfies { animationDuration: number; enterTransition: Transition };

/** Punta redondeada sobre una base recta; al señalar una, las demás se apagan. */
export const BAR_PROPS = {
  lineCap: 4,
  squareBase: true,
  fadedOpacity: 0.45,
} as const;

/** Barras apiladas: 2px de aire entre segmentos. */
export const STACKED_BAR_PROPS = { ...BAR_PROPS, stackGap: 2 } as const;

/** Relleno de puntos: la parte de una barra que todavía no es definitiva. */
export const SOFT_DITHER = {
  cell: 3,
  from: 0.95,
  to: 0.25,
  tint: 0.14,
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

/** Nombre de una línea de referencia, encima de un extremo. A la izquierda los
 *  acumulados van bajos; si la línea también, el espacio libre está a la
 *  derecha. */
export function ReferenceLabel({
  value,
  children,
}: {
  value: number;
  children: string;
}) {
  const { innerWidth, innerHeight } = useChartStable();
  const yScale = useYScale();
  if (innerWidth <= 0) return null;

  const y = yScale(value) ?? 0;
  const isLow = y > innerHeight * 0.6;

  return (
    <text
      x={isLow ? innerWidth : 0}
      y={y - 6}
      textAnchor={isLow ? "end" : "start"}
      // El borde del color del fondo la separa de las líneas que la crucen.
      className="fill-muted-foreground stroke-card text-xs [paint-order:stroke]"
      strokeWidth={4}
      strokeLinejoin="round"
    >
      {children}
    </text>
  );
}

/** Franja detrás de ciertas columnas: el mes elegido o los fines de semana. */
export function ColumnBands({
  isMarked,
  hasLabel,
}: {
  isMarked: (index: number) => boolean;
  /** Abarca también el nombre de la columna, como una pestaña. */
  hasLabel?: boolean;
}) {
  const { data, barScale, bandWidth, barXAccessor, innerHeight, margin } =
    useChartStable();
  if (!barScale || !bandWidth || !barXAccessor) return null;

  const step = barScale.step();
  const top = hasLabel ? 4 - margin.top : 0;
  const bottom = hasLabel ? innerHeight + margin.bottom - 4 : innerHeight;

  // Las columnas contiguas van en una sola franja: dos pegadas dejan ver la
  // costura.
  const runs: { x: number; count: number }[] = [];
  data.forEach((row, index) => {
    if (!isMarked(index)) return;
    const last = runs.at(-1);
    if (last && isMarked(index - 1)) last.count += 1;
    else {
      const x = barScale(barXAccessor(row)) ?? 0;
      runs.push({ x: x - (step - bandWidth) / 2, count: 1 });
    }
  });

  return runs.map(({ x, count }) => (
    <rect
      key={x}
      x={x}
      y={top}
      width={step * count}
      height={bottom - top}
      rx={hasLabel ? 5 : 0}
      className="fill-muted"
    />
  ));
}

// bklit decide el orden de las capas por el nombre del componente; con éste, la
// franja queda sobre la retícula y debajo de las barras.
ColumnBands.displayName = "ReferenceArea";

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
                backgroundColor: `color-mix(in oklab, ${color} 14%, transparent)`,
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
