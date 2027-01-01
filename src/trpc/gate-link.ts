import type { TRPCLink } from "@trpc/client";
import { observable } from "@trpc/server/observable";

import { codeOf } from "~/lib/api-errors";
import { leaveTo } from "~/lib/leave";
import { accessHref } from "~/lib/return-to";
import { STALE_PAGE_PARAM } from "~/lib/shown-workspace";
import type { AppRouter } from "~/server/api/root";

/** A dónde mandar a quien ya no tiene sesión, se quedó sin espacio o cambió de
 *  espacio en otra pestaña. */
function gateFor(error: unknown): string | null {
  switch (codeOf(error)) {
    case "UNAUTHORIZED": {
      const { pathname, search } = window.location;
      return accessHref("/login", pathname + search);
    }
    case "PRECONDITION_FAILED":
      return "/onboarding";
    case "CONFLICT":
      // Sin los parámetros que hubiera: pueden señalar algo del otro espacio.
      return `${window.location.pathname}?${STALE_PAGE_PARAM}=1`;
    default:
      return null;
  }
}

/**
 * Si la sesión caducó o la página se quedó con otro espacio, la respuesta ya no
 * le sirve a nadie: se sale, y la petición se queda esperando para que la
 * pantalla no alcance a enseñar una falla.
 */
export const gateLink: TRPCLink<AppRouter> =
  () =>
  ({ op, next }) =>
    observable((observer) =>
      next(op).subscribe({
        next: (value) => observer.next(value),
        error: (error) => {
          const gate = typeof window === "undefined" ? null : gateFor(error);
          if (gate) leaveTo(gate);
          else observer.error(error);
        },
        complete: () => observer.complete(),
      }),
    );
