import { TRPCClientError } from "@trpc/client";
import { toast } from "sonner";

import { isOkResult } from "~/lib/api-types";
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

/**
 * Avisos de una mutación. Los routers devuelven `status` en vez de lanzar, así
 * que un "éxito" de React Query todavía puede ser un error.
 */
export function withToasts<
  T extends { status: number; message: string; result: unknown },
>({
  success,
  error,
  undo,
  onDone,
}: {
  success?: string;
  error: string;
  /** Lo reversible no pide confirmación: se hace y se ofrece deshacerlo. */
  undo?: () => void;
  /** Si devuelve una promesa, la mutación sigue pendiente hasta que termina. */
  onDone?: (result: NonNullable<T["result"]>) => void | Promise<unknown>;
}) {
  return {
    onSuccess: (data: T) => {
      if (!isOkResult(data)) {
        toast.error(data.message || error);
        return;
      }
      if (success) {
        toast.success(
          success,
          undo ? { action: { label: "Deshacer", onClick: undo } } : undefined,
        );
      }
      return onDone?.(data.result as NonNullable<T["result"]>);
    },
    onError: (cause: unknown) => {
      toast.error(errorMessage(cause, error));
    },
  };
}
