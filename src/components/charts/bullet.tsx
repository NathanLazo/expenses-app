import { cn } from "~/lib/utils";

type BulletProps = {
  value: number;
  /** Se dibuja como una marca vertical. */
  reference?: number | null;
  /** La referencia es un tope: lo que lo rebasa va en rojo. */
  isLimit?: boolean;
  /** Lo que mide la pista completa. Todas las barras de una lista usan la misma. */
  scale: number;
  color: string;
  className?: string;
};

const MOTION_CLASS =
  "transition-transform duration-300 ease-in-out motion-reduce:transition-none";

/**
 * Barra con marca de referencia. Al cambiar de referencia o de periodo sólo se
 * mueve con `transform`.
 */
export function Bullet({
  value,
  reference = null,
  isLimit = false,
  scale,
  color,
  className,
}: BulletProps) {
  const percent = (amount: number) =>
    Math.min(Math.max(amount / Math.max(scale, 1), 0), 1) * 100;
  const isOver = isLimit && reference !== null && value > reference;

  return (
    // La marca se mueve con una capa del ancho de la pista: sin recortarla
    // ensancharía la página.
    <span
      aria-hidden
      className={cn(
        "relative block h-2 overflow-clip [overflow-clip-margin:2px]",
        className,
      )}
    >
      <span className="absolute inset-x-0 inset-y-0.5 overflow-hidden">
        {/* El excedente va debajo: si deja de haber tope, el color lo cubre.
            Escondido mide un poco menos, para que no asome en el borde. */}
        <Fill
          percent={percent(value) - (isOver ? 0 : 1)}
          className="bg-destructive"
        />
        <Fill
          percent={percent(isOver ? reference : value)}
          className={cn(isOver && "rounded-none")}
          color={color}
        />
      </span>
      {reference !== null ? (
        <span
          className={cn("absolute inset-0", MOTION_CLASS)}
          style={{ transform: `translateX(${percent(reference)}%)` }}
        >
          <span className="bg-foreground ring-card absolute inset-y-0 left-0 w-0.5 -translate-x-1/2 ring-1" />
        </span>
      ) : null}
    </span>
  );
}

function Fill({
  percent,
  color,
  className,
}: {
  percent: number;
  color?: string;
  className?: string;
}) {
  return (
    <span
      className={cn("absolute inset-0 rounded-r-full", MOTION_CLASS, className)}
      style={{
        backgroundColor: color,
        transform: `translateX(-${100 - percent}%)`,
      }}
    />
  );
}
