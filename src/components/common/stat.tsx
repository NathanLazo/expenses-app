import { cn } from "~/lib/utils";

type StatProps = {
  label: string;
  /** Un `<InfoHint>` junto al nombre. */
  hint?: React.ReactNode;
  value: React.ReactNode;
  note?: React.ReactNode;
  className?: string;
};

/** Cifra dentro de un panel. En un contenedor angosto el importe pasa a la
 *  derecha; en uno ancho queda debajo del nombre. */
export function Stat({ label, hint, value, note, className }: StatProps) {
  return (
    <div
      className={cn(
        "flex min-h-16 items-center justify-between gap-4 px-4 py-3 @4xl:flex-col @4xl:items-start @4xl:justify-center @4xl:gap-0.5",
        className,
      )}
    >
      <div className="min-w-0 @4xl:contents">
        <dt className="text-muted-foreground text-ui flex items-center gap-0.5">
          {label}
          {hint}
        </dt>
        {note ? (
          <dd className="text-muted-foreground text-xs text-pretty tabular-nums @4xl:order-last @4xl:mt-0.5">
            {note}
          </dd>
        ) : null}
      </div>
      <dd className="text-figure shrink-0 font-medium">{value}</dd>
    </div>
  );
}
