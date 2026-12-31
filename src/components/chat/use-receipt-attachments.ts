"use client";

import { upload } from "@vercel/blob/client";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { useDiscardReceipt } from "~/components/expenses/receipt-field";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import {
  ACCEPTED_RECEIPT_TYPES,
  MAX_RECEIPT_BYTES,
  compressReceiptImage,
  receiptPrefix,
} from "~/lib/receipt-image";

export type ChatAttachment = {
  id: string;
  /** objectURL local: se ve al instante, sin esperar a que suba. */
  previewUrl: string;
  status: "uploading" | "ready" | "error";
  /** De 0 a 100. */
  progress: number;
  /** URL que se manda al modelo. `null` mientras sube o si falló. */
  url: string | null;
  mediaType: string;
  /** La foto está en el store, no en un data URL: se puede guardar con el
   *  gasto, y si no se usa hay que soltarla. */
  isPersisted: boolean;
};

export const MAX_ATTACHMENTS = 5;

function readAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    // `readAsDataURL` siempre entrega texto; el tipo cubre también los búferes.
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("No se pudo leer la imagen"));
    reader.readAsDataURL(file);
  });
}

/**
 * Fotos que se van a mandar en el chat: comprime, sube al mismo store que el
 * formulario de gastos y expone el progreso. Así el asistente puede guardar la
 * foto tal cual en el gasto que proponga.
 */
export function useReceiptAttachments() {
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const discardReceipt = useDiscardReceipt();
  const { workspace } = useWorkspace();

  // Copia al día para lo que termina después: una subida puede acabar cuando la
  // foto ya se quitó o la persona ya cambió de pantalla.
  const current = useRef<ChatAttachment[]>([]);
  const commit = (next: ChatAttachment[]) => {
    current.current = next;
    setAttachments(next);
  };

  const discard = useRef(discardReceipt);
  useEffect(() => {
    discard.current = discardReceipt;
  });

  /** Suelta lo que ya no se va a mandar. */
  const release = (attachment: ChatAttachment) => {
    URL.revokeObjectURL(attachment.previewUrl);
    if (attachment.isPersisted) discard.current(attachment.url);
  };

  const latestRelease = useRef(release);
  useEffect(
    () => () => {
      current.current.forEach(latestRelease.current);
      current.current = [];
    },
    [],
  );

  /** `false` si la foto ya no está. */
  const patch = (id: string, change: Partial<ChatAttachment>) => {
    if (!current.current.some((item) => item.id === id)) return false;
    commit(
      current.current.map((item) =>
        item.id === id ? { ...item, ...change } : item,
      ),
    );
    return true;
  };

  const send = async (id: string, file: File) => {
    const photo = await compressReceiptImage(file);
    if (photo.size > MAX_RECEIPT_BYTES) {
      patch(id, { status: "error" });
      toast.error("La foto pesa demasiado", {
        description: "Intenta con una imagen de menor resolución.",
      });
      return;
    }

    try {
      const { url } = await upload(
        `${receiptPrefix(workspace.id)}${photo.name}`,
        photo,
        {
          access: "public",
          handleUploadUrl: "/api/receipts/upload",
          contentType: photo.type,
          onUploadProgress: ({ percentage }) =>
            patch(id, { progress: percentage }),
        },
      );
      const isKept = patch(id, {
        status: "ready",
        url,
        mediaType: photo.type,
        isPersisted: true,
      });
      if (!isKept) discard.current(url);
    } catch (error) {
      // Sin store el modelo puede leer la foto igual, aunque después no se
      // pueda guardar con el gasto.
      console.error(error);
      patch(id, {
        status: "ready",
        url: await readAsDataUrl(photo),
        mediaType: photo.type,
      });
    }
  };

  const add = (files: File[]) => {
    const photos = files.filter(({ type }) =>
      ACCEPTED_RECEIPT_TYPES.includes(type),
    );
    if (photos.length < files.length) {
      toast.error("Ese archivo no se puede leer", {
        id: "chat-adjuntos",
        description: "Usa una foto JPG, PNG, WEBP o HEIC.",
      });
    }

    const room = MAX_ATTACHMENTS - current.current.length;
    if (photos.length > room) {
      toast.error(`Hasta ${MAX_ATTACHMENTS} fotos por mensaje`, {
        id: "chat-adjuntos",
      });
    }

    for (const file of photos.slice(0, room)) {
      const id = crypto.randomUUID();
      commit([
        ...current.current,
        {
          id,
          previewUrl: URL.createObjectURL(file),
          status: "uploading",
          progress: 0,
          url: null,
          mediaType: file.type,
          isPersisted: false,
        },
      ]);
      send(id, file).catch((error: unknown) => {
        console.error(error);
        patch(id, { status: "error" });
      });
    }
  };

  return {
    attachments,
    isUploading: attachments.some(({ status }) => status === "uploading"),
    add,
    remove: (id: string) => {
      const target = current.current.find((item) => item.id === id);
      if (target) release(target);
      commit(current.current.filter((item) => item.id !== id));
    },
    /** Entrega las fotos listas: ya viajan con el mensaje. */
    take: () => {
      const taken = current.current;
      taken.forEach(({ previewUrl }) => URL.revokeObjectURL(previewUrl));
      commit([]);
      return taken.flatMap(({ url, mediaType }) =>
        url ? [{ type: "file" as const, url, mediaType }] : [],
      );
    },
  };
}
