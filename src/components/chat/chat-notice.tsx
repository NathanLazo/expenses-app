"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";

import { Button } from "~/components/ui/button";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { rejectionOf } from "~/lib/chat-errors";

/** Qué salió mal y qué se puede hacer. Lo confirmado nunca se repite solo. */
export function ChatNotice({
  error,
  isWaiting,
  onRetry,
  onStartOver,
}: {
  error: Error;
  /** Hay algo por confirmar otra vez: ese botón es el reintento. */
  isWaiting: boolean;
  onRetry: () => void;
  onStartOver: () => void;
}) {
  const { isOwner } = useWorkspace();
  const rejection = rejectionOf(error);
  const message = rejection?.message ?? "La respuesta se cortó a la mitad.";

  const retry = isWaiting ? null : (
    <Button size="sm" variant="outline" onClick={onRetry}>
      Reintentar
    </Button>
  );

  const { hint, action } = ((): {
    hint?: string;
    action: React.ReactNode;
  } => {
    switch (rejection?.error) {
      case "UNAUTHORIZED":
        return {
          action: (
            <Button asChild size="sm" variant="outline">
              {/* Carga completa: la sesión de esta página ya no sirve. */}
              <a href="/login?volver=/chat">Volver a entrar</a>
            </Button>
          ),
        };
      case "CONFLICT":
        return {
          action: (
            <Button asChild size="sm" variant="outline">
              <a href="/chat">Recargar</a>
            </Button>
          ),
        };
      case "PAYMENT_REQUIRED":
        return isOwner
          ? {
              action: (
                <Button asChild size="sm" variant="outline">
                  <Link href="/settings/billing">Activar plan</Link>
                </Button>
              ),
            }
          : {
              hint: "Pide a quien lo creó que active el plan.",
              action: null,
            };
      case "CONVERSATION_FULL":
      case "VALIDATION_ERROR":
        return {
          action: (
            <Button size="sm" variant="outline" onClick={onStartOver}>
              Nueva conversación
            </Button>
          ),
        };
      case "LIMIT_REACHED":
        return { action: null };
      default:
        return {
          hint: isWaiting ? "Confirma otra vez para reintentar." : undefined,
          action: retry,
        };
    }
  })();

  return (
    <div
      role="alert"
      className="chat-enter bg-muted text-ui flex min-h-12 flex-wrap items-center gap-x-3 gap-y-2 rounded-lg px-4 py-2"
    >
      <TriangleAlert aria-hidden className="text-destructive size-4 shrink-0" />
      <p className="min-w-0 flex-1 basis-52 text-pretty">
        {message}
        {hint ? <span className="text-muted-foreground"> {hint}</span> : null}
      </p>
      {action}
    </div>
  );
}
