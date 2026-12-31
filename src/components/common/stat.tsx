import { HintedLabel } from "~/components/common/info-hint";
import { Skeleton } from "~/components/ui/skeleton";
import { cn } from "~/lib/utils";

type StatProps = {
  label: string;
  /** Un `<InfoHint>` junto al nombre. */
  hint?: React.ReactNode;
  /** `null` si todavía no hay una; la nota dice cómo tenerla. */
  value: React.ReactNode;
  note?: React.ReactNode;
  isLoading?: boolean;
  className?: string;
};

/** Cifra dentro de un panel. En un contenedor angosto el importe pasa a la
 *  derecha; en uno ancho, o si no caben juntos, queda debajo del nombre. */
export function Stat({
  label,
  hint,
  value,
  note,
  isLoading,
  className,
}: StatProps) {
  return (
    <div
      className={cn(
        "flex min-h-16 flex-wrap items-center justify-between gap-x-4 px-4 py-3 @4xl:flex-col @4xl:flex-nowrap @4xl:items-start @4xl:justify-center @4xl:gap-0.5",
        className,
      )}
    >
      <div className="min-w-24 flex-1 @4xl:contents">
        <dt className="text-muted-foreground text-ui">
          <HintedLabel hint={hint}>{label}</HintedLabel>
        </dt>
        {note || isLoading ? (
          <dd className="text-muted-foreground text-xs text-pretty tabular-nums @4xl:order-last @4xl:mt-0.5">
            {isLoading ? <Skeleton className="h-4 w-24" /> : note}
          </dd>
        ) : null}
      </div>
      {/* Sin cifra manda la nota; un renglón vacío parecería un error. */}
      {isLoading || value !== null ? (
        <dd className="text-figure h-7 shrink-0 font-medium">
          {isLoading ? <Skeleton className="h-7 w-28" /> : value}
        </dd>
      ) : null}
    </div>
  );
}
