"use client";

import { useEffect } from "react";

import { ErrorState } from "~/components/common/error-state";
import { Page } from "~/components/layout/page";

/** Falló una página: la navegación sigue en su lugar para poder salir. */
export default function PageError({ error }: { error: Error }) {
  useEffect(() => console.error(error), [error]);

  return (
    <Page title="Algo falló">
      <ErrorState
        title="No se pudo abrir esta página"
        onRetry={() => window.location.reload()}
        className="flex-1"
      />
    </Page>
  );
}
