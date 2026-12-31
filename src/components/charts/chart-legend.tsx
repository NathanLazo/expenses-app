import { cn } from "~/lib/utils";

// Vive aparte de `chart-kit` para que una pantalla pueda pintarla sin traer
// consigo la librería de gráficas.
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
