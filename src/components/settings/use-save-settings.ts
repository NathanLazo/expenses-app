"use client";

import { toast } from "sonner";

import { errorMessage } from "~/lib/api-errors";
import { isOkResult } from "~/lib/api-types";
import { api, type RouterInputs } from "~/trpc/react";

type SettingsPatch = RouterInputs["useSettings"]["update"];
type Envelope = { status: number; message: string; result: unknown };

/** Uno solo a la vez: el último cambio reemplaza al aviso anterior. */
const TOAST_ID = "ajustes";

/** Los cambios se envían de uno en uno: si dos salen juntos, el servidor podría
 *  quedarse con el primero. */
const IN_ORDER = { scope: { id: "ajustes" } };

async function announce(
  request: Promise<Envelope>,
  {
    message,
    undo,
    rollback,
  }: { message: string; undo?: () => void; rollback: () => void },
) {
  let problem: string | null = null;
  try {
    const data = await request;
    if (!isOkResult(data)) problem = data.message;
  } catch (cause) {
    problem = errorMessage(cause, "No se pudo guardar. Inténtalo de nuevo.");
  }

  if (problem) {
    rollback();
    toast.error(problem, { id: TOAST_ID, action: undefined });
    return;
  }
  toast.success(message, {
    id: TOAST_ID,
    action: undo ? { label: "Deshacer", onClick: undo } : undefined,
  });
}

/**
 * Los ajustes se guardan al cambiarlos, sin botón de guardar. Todos se pueden
 * revertir, así que en vez de confirmar antes se ofrece deshacer después. La
 * pantalla enseña el valor nuevo de inmediato y regresa al anterior si falla.
 */
export function useSaveSettings() {
  const utils = api.useUtils();
  const update = api.useSettings.update.useMutation(IN_ORDER);
  const renameWorkspace = api.useWorkspaces.rename.useMutation(IN_ORDER);

  const save = async (
    patch: SettingsPatch,
    message: string,
    canUndo = true,
  ) => {
    // Una lectura en camino traería el valor viejo y pisaría el nuevo.
    await utils.useSettings.get.cancel();
    const before = utils.useSettings.get.getData();
    const current = before?.result;
    if (current) {
      utils.useSettings.get.setData(undefined, {
        ...before,
        result: { ...current, ...patch },
      });
    }

    const previous = current && {
      ...(patch.currency !== undefined && { currency: current.currency }),
      ...(patch.cycleStartDay !== undefined && {
        cycleStartDay: current.cycleStartDay,
      }),
      ...(patch.monthlyBudget !== undefined && {
        monthlyBudget: current.monthlyBudget,
      }),
      ...(patch.timeZone !== undefined &&
        current.timeZone && { timeZone: current.timeZone }),
    };

    await announce(update.mutateAsync(patch), {
      message,
      rollback: () => utils.useSettings.get.setData(undefined, before),
      undo:
        canUndo && previous
          ? () => void save(previous, "Cambio deshecho", false)
          : undefined,
    });
  };

  const rename = async (name: string, canUndo = true) => {
    await utils.useWorkspaces.getSession.cancel();
    const before = utils.useWorkspaces.getSession.getData();
    const current = before?.result?.current;
    if (before?.result && current) {
      utils.useWorkspaces.getSession.setData(undefined, {
        ...before,
        result: { ...before.result, current: { ...current, name } },
      });
    }

    await announce(renameWorkspace.mutateAsync({ name }), {
      message: canUndo ? "Nombre guardado" : "Cambio deshecho",
      rollback: () => utils.useWorkspaces.getSession.setData(undefined, before),
      undo:
        canUndo && current ? () => void rename(current.name, false) : undefined,
    });
  };

  return { save, rename };
}
