import { Label } from "~/components/ui/label";
import { Skeleton } from "~/components/ui/skeleton";
import { cn } from "~/lib/utils";

type SettingRowProps = {
  label: string;
  description?: React.ReactNode;
  /** El campo que nombra la etiqueta. Sin él, la fila es sólo texto. */
  htmlFor?: string;
  descriptionId?: string;
  children: React.ReactNode;
  className?: string;
};

/** Ajuste con su nombre a la izquierda y su control a la derecha; en angosto,
 *  uno debajo del otro. */
export function SettingRow({
  label,
  description,
  htmlFor,
  descriptionId,
  children,
  className,
}: SettingRowProps) {
  return (
    <div
      className={cn(
        "grid gap-2 px-4 py-4 @2xl:grid-cols-[minmax(0,1fr)_16rem] @2xl:items-center @2xl:gap-8",
        className,
      )}
    >
      <div className="min-w-0 space-y-1">
        {htmlFor ? (
          <Label htmlFor={htmlFor} className="text-ui">
            {label}
          </Label>
        ) : (
          <p className="text-ui leading-none font-medium">{label}</p>
        )}
        {description ? (
          <p
            id={descriptionId}
            className="text-muted-foreground text-ui text-pretty"
          >
            {description}
          </p>
        ) : null}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function SettingRowSkeleton() {
  return (
    <div className="grid gap-2 px-4 py-4 @2xl:grid-cols-[minmax(0,1fr)_16rem] @2xl:items-center @2xl:gap-8">
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-28" />
        <Skeleton className="h-3.5 w-56 max-w-full" />
      </div>
      <Skeleton className="h-9 w-full" />
    </div>
  );
}
