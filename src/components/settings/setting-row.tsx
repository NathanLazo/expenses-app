import { Label } from "~/components/ui/label";
import { Skeleton } from "~/components/ui/skeleton";
import { cn } from "~/lib/utils";

type SettingRowProps = {
  label: string;
  description?: React.ReactNode;
  /** Lo que hay que corregir, en lugar de la descripción. */
  problem?: string | null;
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
  problem,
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
          <Label htmlFor={htmlFor} className="text-ui leading-none">
            {label}
          </Label>
        ) : (
          <p className="text-ui leading-none font-medium">{label}</p>
        )}
        {description ? (
          // Uno sobre otro: el mensaje aparece sin mover lo de abajo.
          <p
            id={descriptionId}
            className="text-ui grid text-pretty *:col-start-1 *:row-start-1"
          >
            <span
              className={cn("text-muted-foreground", problem && "invisible")}
            >
              {description}
            </span>
            {problem ? (
              <span role="alert" className="text-destructive">
                {problem}
              </span>
            ) : null}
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
