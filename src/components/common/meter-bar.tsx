import { cn } from "~/lib/utils";

/** Cuánto se lleva de un tope. Es un dibujo: el dato va escrito al lado. */
export function MeterBar({
  ratio,
  className,
}: {
  ratio: number;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={cn("bg-track h-1 overflow-hidden rounded-full", className)}
    >
      <div
        className="bg-primary h-full origin-left rounded-full transition-transform duration-300 ease-out motion-reduce:transition-none"
        style={{ transform: `scaleX(${Math.min(Math.max(ratio, 0), 1)})` }}
      />
    </div>
  );
}
