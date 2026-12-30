import { CloudAlert } from "lucide-react";

import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

/** Falló una lectura. Siempre ofrece reintentar. */
export function ErrorState({
  title = "No se pudieron cargar los datos",
  onRetry,
  className,
}: {
  title?: string;
  onRetry: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center gap-3 px-6 py-12 text-center",
        className,
      )}
    >
      <CloudAlert className="text-muted-foreground size-5" />
      <div className="space-y-1">
        <p className="font-medium">{title}</p>
        <p className="text-muted-foreground text-ui">
          Revisa tu conexión e inténtalo de nuevo.
        </p>
      </div>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Reintentar
      </Button>
    </div>
  );
}
