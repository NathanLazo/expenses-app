"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";

/**
 * Filtro que vive en la dirección, para llegar a él desde otra pantalla. Los
 * datos ya están en el navegador, así que cambiarlo no vuelve a pedir la página.
 */
export function useFilterParam(name: string) {
  const value = useSearchParams().get(name);

  const setValue = useCallback(
    (next: string | null) => {
      const params = new URLSearchParams(window.location.search);
      if (next) params.set(name, next);
      else params.delete(name);
      const query = params.toString();
      window.history.replaceState(
        null,
        "",
        query ? `?${query}` : window.location.pathname,
      );
    },
    [name],
  );

  return [value, setValue] as const;
}
