"use client";

import { saveOptimistic } from "~/lib/api-errors";
import { api, type RouterInputs } from "~/trpc/react";

type SettingsPatch = RouterInputs["useSettings"]["update"];

const ID = "ajustes";

/** Los cambios se envían de uno en uno: si dos salen juntos, el servidor podría
 *  quedarse con el primero. */
const IN_ORDER = { scope: { id: ID } };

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
    const { get } = utils.useSettings;
    const before = get.getData();
    const current = before?.result;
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

    await saveOptimistic({
      id: ID,
      show: () =>
        get.setData(
          undefined,
          current ? { ...before, result: { ...current, ...patch } } : before,
        ),
      rollback: () => get.setData(undefined, before),
      cancelReads: () => get.cancel(),
      send: () => update.mutateAsync(patch),
      message,
      undo:
        canUndo && previous
          ? () => void save(previous, "Cambio deshecho", false)
          : undefined,
    });
  };

  const rename = async (name: string, canUndo = true) => {
    const { getSession } = utils.useWorkspaces;
    const before = getSession.getData();
    const current = before?.result?.current;

    await saveOptimistic({
      id: ID,
      show: () =>
        getSession.setData(
          undefined,
          before?.result && current
            ? {
                ...before,
                result: { ...before.result, current: { ...current, name } },
              }
            : before,
        ),
      rollback: () => getSession.setData(undefined, before),
      cancelReads: () => getSession.cancel(),
      send: () => renameWorkspace.mutateAsync({ name }),
      message: canUndo ? "Nombre guardado" : "Cambio deshecho",
      undo:
        canUndo && current ? () => void rename(current.name, false) : undefined,
    });
  };

  return { save, rename };
}
