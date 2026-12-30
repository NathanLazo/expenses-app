import { TRPCClientError } from "@trpc/client";

import type { AppRouter } from "~/server/api/root";

const codeOf = (error: unknown) =>
  error instanceof TRPCClientError
    ? (error as TRPCClientError<AppRouter>).data?.code
    : undefined;

/** A dónde mandar a quien ya no tiene sesión o se quedó sin espacio. */
export function gateFor(error: unknown): string | null {
  switch (codeOf(error)) {
    case "UNAUTHORIZED": {
      const { pathname, search } = window.location;
      return `/login?volver=${encodeURIComponent(pathname + search)}`;
    }
    case "PRECONDITION_FAILED":
      return "/onboarding";
    default:
      return null;
  }
}

/** Lo que se le dice a la persona. Los permisos y el plan los explica el
 *  servidor; el resto son fallas técnicas que no debería leer. */
export function errorMessage(error: unknown, fallback: string) {
  const code = codeOf(error);
  return (code === "FORBIDDEN" || code === "PAYMENT_REQUIRED") &&
    error instanceof Error
    ? error.message
    : fallback;
}
