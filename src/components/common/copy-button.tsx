"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

/** Copia un valor y lo confirma en el propio botón. Las dos etiquetas ocupan el
 *  mismo lugar para que el ancho no cambie; en angosto queda sólo el ícono. */
export function CopyButton({
  value,
  label,
  className,
}: {
  value: string;
  label: string;
  className?: string;
}) {
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (!isCopied) return;
    const timer = setTimeout(() => setIsCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [isCopied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setIsCopied(true);
    } catch {
      toast.error("El navegador no dejó copiar", { description: value });
    }
  };

  const layer =
    "col-start-1 row-start-1 inline-flex items-center justify-center gap-1.5 transition-[opacity,scale] duration-150 motion-reduce:transition-none";

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => void copy()}
      className={cn("px-2 @lg:px-3", className)}
    >
      <span className="grid">
        <span className={cn(layer, isCopied && "scale-95 opacity-0")}>
          <Copy aria-hidden />
          <span className="sr-only @lg:not-sr-only">{label}</span>
        </span>
        <span
          aria-hidden
          className={cn(layer, !isCopied && "scale-95 opacity-0")}
        >
          <Check aria-hidden className="text-success" />
          <span className="hidden @lg:inline">Copiado</span>
        </span>
      </span>
      <span aria-live="polite" className="sr-only">
        {isCopied ? "Copiado" : ""}
      </span>
    </Button>
  );
}
