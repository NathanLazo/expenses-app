import { cn } from "~/lib/utils";

export type Allocation = {
  id: string;
  name: string;
  icon: string;
  color: string;
  amount: number;
};

/**
 * Un total repartido en partes. Lo que sobra se queda en gris; si las partes
 * suman más que el total, una marca enseña dónde estaba el tope.
 *
 * Cada parte mide lo mismo que la barra y sólo se recorta: al cambiar un monto
 * se deslizan todas sin mover nada más de la página.
 */
export function AllocationBar({
  parts,
  total,
  activeId,
  onActiveChange,
}: {
  parts: Allocation[];
  /** El tope; sin él, la barra mide lo que sumen las partes. */
  total: number | null;
  activeId: string | null;
  onActiveChange: (id: string | null) => void;
}) {
  const assigned = parts.reduce((sum, { amount }) => sum + amount, 0);
  const scale = Math.max(assigned, total ?? 0);
  const percent = (amount: number) => (scale > 0 ? (amount / scale) * 100 : 0);

  let end = 0;
  const segments = parts.map((part) => {
    const start = end;
    end += percent(part.amount);
    return { ...part, start, end };
  });

  return (
    <div
      aria-hidden
      className="@container relative pb-7"
      onPointerLeave={() => onActiveChange(null)}
    >
      <div className="relative h-3">
        <span className="bg-track absolute inset-0 rounded-[2px]" />
        {segments.map(({ id, color, start, end: stop }) => (
          <span
            key={id}
            onPointerEnter={() => onActiveChange(id)}
            className={cn(
              "absolute inset-0 transition-[clip-path,opacity] duration-300 ease-out motion-reduce:transition-opacity",
              activeId && activeId !== id && "opacity-25",
            )}
            style={{
              backgroundColor: color,
              // El punto que falta entre una y otra es el aire que las separa.
              clipPath: `inset(0 calc(${100 - stop}% + 1px) 0 calc(${start}% + 1px) round 2px)`,
            }}
          />
        ))}
        {total !== null && assigned > total ? (
          <Offset at={percent(total)}>
            <span className="bg-foreground ring-card absolute -inset-y-1 left-0 w-0.5 -translate-x-1/2 ring-1" />
          </Offset>
        ) : null}
      </div>

      {segments.map(({ id, icon, start, end: stop }) => {
        const share = stop - start;
        return (
          <Offset
            key={id}
            at={(start + stop) / 2}
            className={cn(
              "top-4 bottom-0 transition-[transform,opacity]",
              activeId && activeId !== id && "opacity-25",
              // Sin espacio, los iconos se encimarían.
              share < 3.5 ? "hidden" : share < 8 && "@max-xl:hidden",
            )}
          >
            <span className="absolute top-1 left-0 -translate-x-1/2 text-sm leading-none">
              {icon}
            </span>
          </Offset>
        );
      })}
    </div>
  );
}

/** Capa del ancho de la barra: moverla un porcentaje mueve su borde izquierdo
 *  hasta ese punto. */
function Offset({
  at,
  className,
  children,
}: {
  at: number;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "pointer-events-none absolute inset-x-0 inset-y-0 transition-transform duration-300 ease-out motion-reduce:transition-none",
        className,
      )}
      style={{ transform: `translateX(${at}%)` }}
    >
      {children}
    </span>
  );
}
