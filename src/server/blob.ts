import "server-only";

import { del } from "@vercel/blob";

import { env } from "~/env";
import { receiptPrefix } from "~/lib/receipt-image";

/** Nuestro store, y no cualquiera de Vercel Blob. Su nombre viene en el token:
 *  `vercel_blob_rw_<store>_<secreto>`. */
const storeId = env.BLOB_READ_WRITE_TOKEN?.split("_")[3];
const BLOB_HOST = storeId
  ? `${storeId.toLowerCase()}.public.blob.vercel-storage.com`
  : null;

/** Tope de URLs por llamada a `del`. */
const DELETE_BATCH = 100;

function parseBlobUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === BLOB_HOST ? url : null;
  } catch {
    return null;
  }
}

/** ¿La imagen vive en la carpeta de este espacio, dentro de nuestro store? */
export function isWorkspaceReceipt(workspaceId: string, value: string) {
  const path = parseBlobUrl(value)?.pathname;
  // Nuestras rutas no llevan caracteres codificados: un `%2F` sólo puede ser un
  // intento de salirse de la carpeta.
  return Boolean(
    path?.startsWith(`/${receiptPrefix(workspaceId)}`) && !path.includes("%"),
  );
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
