"use client";

import { useEffect, useState } from "react";

import { ErrorState } from "~/components/common/error-state";
import { ModalBody } from "~/components/ui/responsive-modal";
import { Skeleton } from "~/components/ui/skeleton";

function whenIdle(run: () => void) {
  if (typeof window === "undefined") return;
  // Safari no tiene `requestIdleCallback`.
  const start = () =>
    "requestIdleCallback" in window
      ? window.requestIdleCallback(run)
      : setTimeout(run, 200);
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
}

/**
 * Formulario que se descarga aparte, para que ninguna pantalla espere por él.
 * Se pide en cuanto el navegador queda libre: al abrir el diálogo ya está.
 */
export function lazyForm<Props extends object>(
  load: () => Promise<React.ComponentType<Props>>,
) {
  let Form: React.ComponentType<Props> | null = null;
  const fetchForm = async () => {
    Form ??= await load();
  };
  // Si falla aquí no hay a quién avisar: se vuelve a intentar al abrirlo.
  whenIdle(() => void fetchForm().catch(() => undefined));

  return function LazyForm(props: Props) {
    const [status, setStatus] = useState<"loading" | "ready" | "failed">(
      Form ? "ready" : "loading",
    );

    useEffect(() => {
      if (status !== "loading") return;
      let isMounted = true;
      const settle = (next: "ready" | "failed") => () => {
        if (isMounted) setStatus(next);
      };
      fetchForm().then(settle("ready"), settle("failed"));
      return () => {
        isMounted = false;
      };
    }, [status]);

    if (Form) return <Form {...props} />;
    if (status === "failed") {
      return (
        <ErrorState
          title="No se pudo abrir el formulario"
          onRetry={() => setStatus("loading")}
        />
      );
    }
    return <FormSkeleton />;
  };
}

/** Lugar de un formulario mientras llegan él o sus datos. */
export function FormSkeleton() {
  return (
    <ModalBody aria-hidden>
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-9 w-full" />
    </ModalBody>
  );
}
