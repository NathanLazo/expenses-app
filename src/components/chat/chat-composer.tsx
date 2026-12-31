"use client";

import type { FileUIPart } from "ai";
import {
  ArrowUp,
  Camera,
  ImagePlus,
  Square,
  TriangleAlert,
  X,
} from "lucide-react";
import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import {
  type ChatAttachment,
  useReceiptAttachments,
} from "~/components/chat/use-receipt-attachments";
import { PAGE_SEARCH_PROPS } from "~/components/layout/use-shortcuts";
import { Button } from "~/components/ui/button";
import { ACCEPTED_RECEIPT_TYPES } from "~/lib/receipt-image";
import { cn } from "~/lib/utils";

export type ChatDraft = { text: string; files: FileUIPart[] };

export type ComposerHandle = {
  focus: () => void;
  /** Deja un texto listo para completarlo o mandarlo. */
  fill: (text: string) => void;
  addPhotos: (files: File[]) => void;
  /** La cámara si el equipo tiene; si no, el selector de archivos. */
  pickPhoto: () => void;
};

type ChatComposerProps = {
  ref: React.Ref<ComposerHandle>;
  placeholder: string;
  isBusy: boolean;
  isDisabled: boolean;
  isDropping: boolean;
  onSend: (draft: ChatDraft) => void;
  onStop: () => void;
  /** Enter sin nada escrito. */
  onEmptyEnter: () => void;
  onEmptyChange: (isEmpty: boolean) => void;
};

const MAX_LENGTH = 4_000;

/** Enviar y detener ocupan el mismo botón. */
const SWAP_CLASS =
  "transition-[opacity,scale] duration-150 starting:scale-90 starting:opacity-0 motion-reduce:starting:scale-100";

const never = () => () => undefined;
// `capture` sólo existe donde el sistema puede abrir la cámara: es más fiable
// que adivinar por el ancho de la ventana.
const canCapture = () => "capture" in document.createElement("input");

/** Lo que se quedó sin mandar al cambiar de pantalla. */
let unsent = "";

export function ChatComposer({
  ref,
  placeholder,
  isBusy,
  isDisabled,
  isDropping,
  onSend,
  onStop,
  onEmptyEnter,
  onEmptyChange,
}: ChatComposerProps) {
  const [text, setText] = useState(() => unsent);
  const { attachments, isUploading, add, remove, take } =
    useReceiptAttachments();
  const hasCamera = useSyncExternalStore(never, canCapture, () => false);

  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  const isEmpty = !text.trim() && attachments.length === 0;
  const hasContent =
    Boolean(text.trim()) || attachments.some(({ url }) => url !== null);
  const canSend = hasContent && !isUploading && !isBusy && !isDisabled;

  useEffect(() => {
    unsent = text;
  }, [text]);
  useEffect(() => onEmptyChange(isEmpty), [isEmpty, onEmptyChange]);

  // El campo crece con el texto; donde el navegador no sabe hacerlo, a mano.
  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field || CSS.supports("field-sizing", "content")) return;
    field.style.height = "auto";
    field.style.height = `${field.scrollHeight}px`;
  }, [text]);

  useImperativeHandle(ref, () => ({
    focus: () => fieldRef.current?.focus({ preventScroll: true }),
    fill: (value) => {
      setText(value);
      fieldRef.current?.focus({ preventScroll: true });
    },
    addPhotos: add,
    pickPhoto: () =>
      (hasCamera ? cameraRef.current : galleryRef.current)?.click(),
  }));

  const submit = () => {
    if (!canSend) return;
    onSend({ text: text.trim(), files: take() });
    setText("");
    // Con el teclado abierto la respuesta no se vería.
    if (matchMedia("(pointer: coarse)").matches) fieldRef.current?.blur();
  };

  const onPick = (event: React.ChangeEvent<HTMLInputElement>) => {
    add([...(event.target.files ?? [])]);
    // Elegir dos veces la misma foto tiene que volver a avisar.
    event.target.value = "";
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className={cn(
        "bg-card border-input focus-within:border-ring focus-within:ring-ring/50 relative rounded-xl border transition-[border-color,box-shadow] duration-150 focus-within:ring-[3px]",
        isDisabled && "bg-muted",
      )}
    >
      {attachments.length > 0 ? (
        <ul
          aria-label="Fotos por enviar"
          className="flex flex-wrap gap-3 p-3 pb-0"
        >
          {attachments.map((attachment) => (
            <Thumbnail
              key={attachment.id}
              attachment={attachment}
              onRemove={() => {
                remove(attachment.id);
                fieldRef.current?.focus({ preventScroll: true });
              }}
            />
          ))}
        </ul>
      ) : null}

      <div className="flex items-end">
        <input
          ref={galleryRef}
          type="file"
          accept={ACCEPTED_RECEIPT_TYPES.join(",")}
          multiple
          hidden
          onChange={onPick}
        />
        {hasCamera ? (
          <>
            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={onPick}
            />
            <ComposerButton
              label="Tomar foto"
              isDisabled={isDisabled}
              onPress={() => cameraRef.current?.click()}
              className="mr-0"
            >
              <Camera />
            </ComposerButton>
          </>
        ) : null}
        <ComposerButton
          label={hasCamera ? "Elegir foto" : "Adjuntar foto"}
          isDisabled={isDisabled}
          onPress={() => galleryRef.current?.click()}
          className={cn("mr-0", hasCamera && "ml-1")}
        >
          <ImagePlus />
        </ComposerButton>

        <label htmlFor="chat-input" className="sr-only">
          Mensaje para el asistente
        </label>
        <textarea
          id="chat-input"
          ref={fieldRef}
          {...PAGE_SEARCH_PROPS}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onPaste={(event) => {
            const files = [...event.clipboardData.files];
            if (files.length === 0) return;
            event.preventDefault();
            add(files);
          }}
          onKeyDown={(event) => {
            // `isComposing` protege a los teclados con acentos y a los IME.
            if (
              event.key !== "Enter" ||
              event.shiftKey ||
              event.nativeEvent.isComposing
            ) {
              return;
            }
            event.preventDefault();
            if (event.repeat) return;
            if (isEmpty) onEmptyEnter();
            else submit();
          }}
          rows={1}
          maxLength={MAX_LENGTH}
          enterKeyHint="send"
          disabled={isDisabled}
          placeholder={placeholder}
          className="placeholder:text-muted-foreground md:text-title field-sizing-content max-h-40 min-w-0 flex-1 resize-none bg-transparent px-2 py-3 text-base leading-6 outline-none disabled:cursor-not-allowed md:leading-6 pointer-coarse:text-base"
        />

        <ComposerButton
          label={
            isBusy
              ? "Detener la respuesta"
              : isUploading
                ? "Espera a que suba la foto"
                : canSend
                  ? "Enviar"
                  : "Escribe un mensaje para enviarlo"
          }
          variant={isBusy ? "secondary" : "default"}
          isDisabled={!isBusy && !canSend}
          onPress={isBusy ? onStop : submit}
        >
          {isBusy ? (
            <Square key="stop" className={cn(SWAP_CLASS, "fill-current")} />
          ) : (
            <ArrowUp key="send" className={SWAP_CLASS} />
          )}
        </ComposerButton>
      </div>

      {isDropping ? (
        <p className="bg-card text-ui fade-enter absolute inset-0 grid place-items-center rounded-xl font-medium">
          Suelta la foto aquí
        </p>
      ) : null}
    </form>
  );
}

/** Botón de 32px con zona táctil de 48. No le quita el foco al texto. */
function ComposerButton({
  label,
  isDisabled,
  onPress,
  variant = "ghost",
  className,
  children,
}: {
  label: string;
  isDisabled: boolean;
  onPress: () => void;
  variant?: "ghost" | "default" | "secondary";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      size="icon"
      variant={variant}
      aria-label={label}
      // `aria-disabled` y no `disabled`: así se puede llegar a él y saber por
      // qué todavía no se puede.
      aria-disabled={isDisabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        if (!isDisabled) onPress();
      }}
      className={cn(
        "relative m-2 size-8 after:absolute after:-inset-2 aria-disabled:opacity-50 aria-disabled:active:scale-100",
        variant === "ghost" && "text-muted-foreground after:-inset-x-0.5",
        className,
      )}
    >
      {children}
    </Button>
  );
}

function Thumbnail({
  attachment: { previewUrl, status, progress },
  onRemove,
}: {
  attachment: ChatAttachment;
  onRemove: () => void;
}) {
  return (
    <li className="chat-enter relative size-14">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={previewUrl}
        alt="Foto por enviar"
        className={cn(
          "image-outline size-full rounded-md object-cover transition-opacity duration-150",
          status !== "ready" && "opacity-50",
        )}
      />

      {status === "uploading" ? (
        <span className="bg-background absolute inset-x-1 bottom-1 h-1 overflow-hidden rounded-full">
          <span
            className="bg-foreground block size-full origin-left transition-transform duration-150 ease-out"
            style={{ transform: `scaleX(${Math.max(progress, 5) / 100})` }}
          />
          <span className="sr-only">Subiendo</span>
        </span>
      ) : null}
      {status === "error" ? (
        <span className="text-destructive absolute inset-0 grid place-items-center">
          <TriangleAlert aria-hidden className="size-5" />
          <span className="sr-only">No se pudo preparar</span>
        </span>
      ) : null}

      <button
        type="button"
        onClick={onRemove}
        aria-label="Quitar foto"
        className="bg-background hover:bg-accent focus-visible:ring-ring/50 absolute -top-2 -right-2 grid size-6 place-items-center rounded-full border transition-[background-color,scale] duration-150 outline-none after:absolute after:-inset-2 focus-visible:ring-[3px] active:scale-[0.96] motion-reduce:active:scale-100"
      >
        <X className="size-3.5" />
      </button>
    </li>
  );
}
