"use client";

import { Camera, Paperclip, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "~/components/ui/button";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import {
  ACCEPTED_RECEIPT_TYPES,
  MAX_RECEIPT_BYTES,
  compressReceiptImage,
  receiptPath,
} from "~/lib/receipt-image";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";

/**
 * Suelta del store una foto que ya no se va a usar. El servidor ignora la
 * petición si algún gasto o ingreso sigue apuntando a esa URL, así que es
 * seguro llamarlo también al editar un movimiento existente.
 */
export function useDiscardReceipt() {
  const discardReceipt = api.useExpenses.discardReceipt.useMutation();

  return (url: string | null | undefined) => {
    if (!url) return;
    discardReceipt.mutate({ url });
  };
}

/**
 * El mismo campo sirve para el ticket de un gasto y para la factura de un
 * ingreso. Los textos van en una tabla cerrada y no armados por concatenación,
 * porque en español el artículo y la concordancia cambian con el sustantivo.
 */
const COPY = {
  ticket: {
    attach: "Adjuntar ticket",
    attached: "Ticket adjunto",
    uploadError: "No se pudo subir el ticket",
    remove: "Quitar ticket",
  },
  factura: {
    attach: "Adjuntar factura",
    attached: "Factura adjunta",
    uploadError: "No se pudo subir la factura",
    remove: "Quitar factura",
  },
} as const;

type ReceiptFieldProps = {
  /** URL de la imagen ya subida, o `null` si todavía no hay ninguna. */
  value: string | null;
  onChange: (url: string | null) => void;
  /** Informa al formulario para bloquear el submit mientras sube la foto. */
  onUploadingChange?: (uploading: boolean) => void;
  onPreview?: (url: string) => void;
  disabled?: boolean;
  /** Qué se está adjuntando; sólo cambia los textos. */
  kind?: keyof typeof COPY;
};

export function ReceiptField({
  value,
  onChange,
  onUploadingChange,
  onPreview,
  disabled,
  kind = "ticket",
}: ReceiptFieldProps) {
  const copy = COPY[kind];
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [progress, setProgress] = useState<number | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [hasCamera, setHasCamera] = useState(false);

  const { workspace } = useWorkspace();
  const discardReceipt = useDiscardReceipt();

  const isUploading = progress !== null;
  const isBusy = Boolean(disabled) || isUploading;

  useEffect(() => {
    // `capture` sólo existe donde el sistema puede abrir la cámara; es más
    // fiable que adivinar por el ancho de la ventana.
    setHasCamera("capture" in document.createElement("input"));
  }, []);

  // Revoca el objectURL del preview local para no filtrar memoria.
  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;

    if (!ACCEPTED_RECEIPT_TYPES.includes(file.type)) {
      toast.error("Formato no admitido", {
        description: "Usa una foto JPG, PNG, WEBP o HEIC.",
      });
      return;
    }

    const preview = URL.createObjectURL(file);
    setLocalPreview(preview);
    setProgress(0);
    onUploadingChange?.(true);

    try {
      const [optimized, { upload }] = await Promise.all([
        compressReceiptImage(file),
        import("@vercel/blob/client"),
      ]);

      if (optimized.size > MAX_RECEIPT_BYTES) {
        toast.error("La foto pesa demasiado", {
          description: "Intenta con una imagen de menor resolución.",
        });
        return;
      }

      const blob = await upload(
        receiptPath(workspace.id, optimized),
        optimized,
        {
          access: "public",
          handleUploadUrl: "/api/receipts/upload",
          contentType: optimized.type,
          onUploadProgress: ({ percentage }) => setProgress(percentage),
        },
      );

      // Si esto era un reemplazo, la foto anterior ya no le sirve a nadie.
      const replaced = value;
      onChange(blob.url);
      discardReceipt(replaced);
    } catch (error) {
      console.error(error);
      toast.error(copy.uploadError, {
        description: "Revisa tu conexión e inténtalo de nuevo.",
      });
    } finally {
      setProgress(null);
      onUploadingChange?.(false);
      setLocalPreview((current) => {
        if (current) URL.revokeObjectURL(current);
        return null;
      });
      // Permite volver a elegir el mismo archivo tras un error.
      if (cameraInputRef.current) cameraInputRef.current.value = "";
      if (galleryInputRef.current) galleryInputRef.current.value = "";
    }
  };

  const shownImage = localPreview ?? value;

  return (
    <div className="flex gap-2">
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(event) => void handleFile(event.target.files?.[0])}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => void handleFile(event.target.files?.[0])}
      />

      {shownImage ? (
        <div className="relative flex h-9 min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-md border pr-1 pl-1">
          <button
            type="button"
            disabled={isUploading || !onPreview}
            onClick={() => onPreview?.(shownImage)}
            className="focus-visible:ring-ring/50 text-ui flex min-w-0 flex-1 items-center gap-2 rounded-sm text-left outline-none focus-visible:ring-[3px]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={shownImage}
              alt=""
              className={cn(
                "image-outline size-7 shrink-0 rounded-sm object-cover transition-opacity duration-150",
                isUploading && "opacity-50",
              )}
            />
            <span aria-live="polite" className="truncate tabular-nums">
              {isUploading
                ? `Subiendo ${Math.round(progress ?? 0)}%`
                : copy.attached}
            </span>
          </button>
          {isUploading ? (
            <span
              aria-hidden
              className="bg-primary absolute inset-x-0 bottom-0 h-0.5 origin-left transition-transform duration-200 ease-out"
              style={{ transform: `scaleX(${(progress ?? 0) / 100})` }}
            />
          ) : (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="text-muted-foreground size-7 shrink-0"
              aria-label={copy.remove}
              disabled={disabled}
              onClick={() => {
                onChange(null);
                discardReceipt(value);
              }}
            >
              <X />
            </Button>
          )}
        </div>
      ) : (
        <>
          <Button
            type="button"
            variant="outline"
            className="min-w-0 flex-1 justify-start font-normal"
            disabled={isBusy}
            onClick={() => galleryInputRef.current?.click()}
          >
            <Paperclip className="text-muted-foreground" />
            <span className="truncate">{copy.attach}</span>
          </Button>
          {hasCamera ? (
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="shrink-0"
              disabled={isBusy}
              aria-label="Tomar foto"
              onClick={() => cameraInputRef.current?.click()}
            >
              <Camera />
            </Button>
          ) : null}
        </>
      )}
    </div>
  );
}
