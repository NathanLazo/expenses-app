import "server-only";

import { del } from "@vercel/blob";

import { receiptPrefix } from "~/lib/receipt-image";

const BLOB_HOST_SUFFIX = ".public.blob.vercel-storage.com";

/** Tope de URLs por llamada a `del`. */
const DELETE_BATCH = 100;

function parseBlobUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    return url.hostname.endsWith(BLOB_HOST_SUFFIX) ? url : null;
  } catch {
    return null;
  }
}

/** ¿La imagen vive en la carpeta de este espacio, dentro de nuestro store? */
export function isWorkspaceReceipt(workspaceId: string, value: string) {
  const url = parseBlobUrl(value);
  return url?.pathname.startsWith(`/${receiptPrefix(workspaceId)}`) ?? false;
}

/**
 * Borra tickets de Vercel Blob cuando se reemplazan o se elimina lo que los
 * usaba.
 *
 * Es una operación best-effort: si falla, la base ya quedó bien y sólo dejamos
 * un archivo huérfano, algo mucho menos grave que romperle la acción al usuario.
 */
export async function deleteReceipts(
  values: readonly (string | null | undefined)[],
) {
  // No mandamos a borrar URLs ajenas al store (datos viejos o manipulados).
  const urls = values.filter(
    (value): value is string => Boolean(value) && parseBlobUrl(value!) !== null,
  );

  for (let start = 0; start < urls.length; start += DELETE_BATCH) {
    try {
      await del(urls.slice(start, start + DELETE_BATCH));
    } catch (error) {
      console.error("[blob] no se pudieron borrar tickets", error);
    }
  }
}

export const deleteReceipt = (url: string | null | undefined) =>
  deleteReceipts([url]);
