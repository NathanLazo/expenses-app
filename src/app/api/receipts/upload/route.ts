import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { type NextRequest, NextResponse } from "next/server";

import { env } from "~/env";
import {
  ACCEPTED_RECEIPT_TYPES,
  MAX_RECEIPT_BYTES,
  receiptPrefix,
} from "~/lib/receipt-image";
import { createTRPCContext } from "~/server/api/trpc";
import { DAY, hasRoom } from "~/server/counters";

/** Fotos al día por persona: guardarlas cuesta. */
const UPLOADS_PER_DAY = 100;

const reject = (status: number, error: string) =>
  NextResponse.json({ error }, { status });

/**
 * Emite los tokens para subir tickets *directamente* del navegador a Vercel
 * Blob. Al no pasar el archivo por la función serverless nos saltamos el límite
 * de 4.5 MB de body y la foto no consume tiempo de ejecución.
 *
 * Cada token sirve sólo para la carpeta del espacio de quien lo pide, y sólo
 * para imágenes de tamaño razonable.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!env.BLOB_READ_WRITE_TOKEN) {
    return reject(
      501,
      "Falta BLOB_READ_WRITE_TOKEN: crea un store de Vercel Blob y vincúlalo al proyecto.",
    );
  }

  const body = (await request
    .json()
    .catch(() => null)) as HandleUploadBody | null;
  if (!body) return reject(400, "Petición no válida");

  try {
    const result = await handleUpload({
      body,
      request,
      // Sólo aquí se exige sesión: el aviso de "subida completa" lo manda Vercel
      // desde sus servidores, y `handleUpload` ya comprueba su firma.
      onBeforeGenerateToken: async (pathname) => {
        const { db, getViewer } = await createTRPCContext({
          headers: request.headers,
        });
        const viewer = await getViewer();

        if (!viewer?.access.canWrite) throw new Error("Sin permiso para subir");
        if (
          !pathname.startsWith(receiptPrefix(viewer.workspaceId)) ||
          pathname.includes("..")
        ) {
          throw new Error("Carpeta no permitida");
        }
        const quota = {
          key: `upload:${viewer.userId}`,
          limit: UPLOADS_PER_DAY,
          window: DAY,
        };
        if (!(await hasRoom(db, quota))) {
          throw new Error("Demasiadas fotos en un día");
        }

        return {
          allowedContentTypes: ACCEPTED_RECEIPT_TYPES,
          addRandomSuffix: true,
          maximumSizeInBytes: MAX_RECEIPT_BYTES,
        };
      },
      onUploadCompleted: async () => {
        // El gasto se guarda desde el cliente con la URL devuelta por `upload()`.
        // Este callback no corre en localhost (Blob no puede alcanzar el host),
        // por eso no dependemos de él para persistir nada.
      },
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("[receipts/upload]", error);
    return reject(400, "No se pudo preparar la subida");
  }
}
