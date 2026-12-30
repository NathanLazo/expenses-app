import { ArrowDownRight, ArrowUpRight, Equal } from "lucide-react";

import { describeChange } from "~/lib/spend-pace";
import { cn } from "~/lib/utils";

type DeltaProps = {
  current: number;
  previous: number;
  /** Contra qué se compara: "noviembre a esta fecha". */
  reference: string;
  /** En un gasto, bajar es la buena noticia. */
  isLowerBetter?: boolean;
  className?: string;
};

/** Cambio contra el periodo anterior, con palabras: la flecha y el color sólo
 *  acompañan. */
export function Delta({
  current,
  previous,
  reference,
  isLowerBetter = false,
  className,
}: DeltaProps) {
  const change = describeChange(current, previous);

  if (!change) {
    return (
      <p className={cn("text-muted-foreground text-ui", className)}>
        Sin movimientos en {reference}
      </p>
    );
  }

  const Icon = { up: ArrowUpRight, down: ArrowDownRight, flat: Equal }[
    change.direction
  ];
  const isGood = (change.direction === "down") === isLowerBetter;

  return (
    <p
      className={cn(
        "text-muted-foreground text-ui flex items-start gap-1",
        className,
      )}
    >
      <Icon
        aria-hidden
        className={cn(
          "mt-0.5 size-4 shrink-0",
          change.direction !== "flat" &&
            (isGood ? "text-success" : "text-destructive"),
        )}
      />
      <span className="tabular-nums">
        <span className="text-foreground font-medium">{change.text}</span> que
        en {reference}
      </span>
    </p>
  );
}
