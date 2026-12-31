"use client";

import { useEffect } from "react";

import { StatusScreen } from "~/components/auth/status-screen";
import { Button } from "~/components/ui/button";

/** Falló algo que envuelve a la app, como leer la sesión. Lo que falla dentro de
 *  una página se queda en `(app)/error.tsx`, con la navegación a la mano. */
export default function RootError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => console.error(error), [error]);

  return (
    <StatusScreen
      title="Algo falló"
      description="No pudimos abrir esta página. Inténtalo de nuevo en un momento."
    >
      <Button
        className="h-11 w-full text-base"
        onClick={() => window.location.reload()}
      >
        Reintentar
      </Button>
      {error.digest ? (
        <p className="text-muted-foreground text-xs">
          Si sigue pasando, comparte este código: {error.digest}
        </p>
      ) : null}
    </StatusScreen>
  );
}
