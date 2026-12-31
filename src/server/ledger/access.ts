import type { PrismaClient } from "@prisma/client";

import { DomainError, notFound } from "~/server/api/contract";
import { isWorkspaceReceipt } from "~/server/blob";

/**
 * Los ids de categoría y cliente llegan del formulario o del modelo del chat.
 * La llave foránea sólo comprueba que existan; que sean de *este* espacio hay
 * que comprobarlo aquí, o un gasto quedaría colgado de la categoría de otro.
 * Lo ajeno se responde igual que lo inexistente.
 */
export async function requireCategory(
  db: PrismaClient,
  workspaceId: string,
  id: string,
) {
  const category = await db.category.findFirst({
    where: { id, workspaceId },
    select: { id: true },
  });
  if (!category) throw notFound("Esa categoría ya no existe");
}

export async function requireClient(
  db: PrismaClient,
  workspaceId: string,
  id: string | null | undefined,
) {
  if (!id) return;
  const client = await db.client.findFirst({
    where: { id, workspaceId },
    select: { id: true },
  });
  if (!client) throw notFound("Ese cliente ya no existe");
}

/**
 * Sólo se guardan imágenes subidas por este espacio. Aceptar cualquier URL
 * permitiría apuntar al ticket de otro y borrarlo después al editar el gasto.
 *
 * `current` es la que ya tenía el movimiento: las anteriores a los espacios de
 * trabajo viven en otra carpeta y deben poder conservarse.
 */
export function assertReceipt(
  workspaceId: string,
  url: string | null | undefined,
  current: string | null = null,
) {
  if (!url || url === current) return;
  if (!isWorkspaceReceipt(workspaceId, url)) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Esa imagen no se subió desde este espacio",
    );
  }
}
