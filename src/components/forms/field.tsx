import { Label } from "~/components/ui/label";
import { cn } from "~/lib/utils";

const helpId = (id: string) => `${id}-ayuda`;

/** Lo que une al campo con su etiqueta y su mensaje. */
export const fieldProps = (id: string, problem: string | null) => ({
  id,
  "aria-invalid": problem ? true : undefined,
  "aria-describedby": helpId(id),
});

/** Campo con su etiqueta arriba y un renglón abajo para la ayuda o para lo que
 *  hay que corregir. */
export function Field({
  id,
  label,
  problem,
  help,
  aside,
  children,
}: {
  id: string;
  label: string;
  problem: string | null;
  help?: React.ReactNode;
  /** Enlace frente a la etiqueta. Va después del campo para no estorbar al
   *  pasar de uno a otro con Tab. */
  aside?: React.ReactNode;
  /** El campo, con `fieldProps`. */
  children: React.ReactNode;
}) {
  return (
    <div className="relative">
      <Label htmlFor={id} className="mb-2">
        {label}
      </Label>
      {children}
      {aside ? (
        <span className="text-ui absolute top-0 right-0 leading-none">
          {aside}
        </span>
      ) : null}
      {/* Alto fijo: el mensaje aparece sin mover lo de abajo. */}
      <p
        id={helpId(id)}
        aria-live="polite"
        className={cn(
          "text-ui mt-1 min-h-5",
          problem ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {problem ?? help}
      </p>
    </div>
  );
}
