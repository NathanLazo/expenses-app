"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { useAppSettings } from "~/hooks/use-app-settings";
import { amountField, parseAmount } from "~/lib/amount";
import { saveOptimistic } from "~/lib/api-errors";
import type { CategoryWithStats } from "~/lib/api-types";
import { api } from "~/trpc/react";

const ID = "limites";

/** El campo enfocado. `text` es `null` mientras no se cambie nada. */
export type LimitEditing = {
  id: string;
  text: string | null;
  error?: string;
};

/**
 * Límites que se escriben en la lista. Lo que se teclea vive aquí y no en el
 * campo, para que el reparto de arriba lo siga; se guarda al salir del campo o
 * con Enter, y Escape lo deja como estaba.
 */
export function useLimitEditing(saved: CategoryWithStats[] | null) {
  const { currency } = useAppSettings();
  const saveLimit = useSaveLimit();
  const [editing, setEditing] = useState<LimitEditing | null>(null);

  const read = (text: string) => {
    const { success, error } = amountField(currency).safeParse(text);
    const amount = parseAmount(text, currency);
    return {
      problem: success ? null : (error.issues[0]?.message ?? "Revisa el monto"),
      // Vacío o cero es no tener límite.
      limit: amount && amount > 0 ? amount : null,
    };
  };

  /** Falso si el monto no sirve; el problema se enseña en su fila. */
  const validate = () => {
    if (!editing?.text) return true;
    const { problem } = read(editing.text);
    if (problem) setEditing({ ...editing, error: problem });
    return !problem;
  };

  const commit = () => {
    if (!validate()) return;
    const category = saved?.find(({ id }) => id === editing?.id);
    const text = editing?.text ?? null;
    if (category && text !== null) {
      const { limit } = read(text);
      if (limit !== category.budget) void saveLimit(category, limit);
    }
    setEditing(null);
  };

  const latest = useRef(commit);
  useEffect(() => {
    latest.current = commit;
  });
  // Al irse de la página con el campo enfocado no siempre hay `blur`.
  useEffect(() => () => latest.current(), []);

  const categories = useMemo(() => {
    const { id: editingId, text = null } = editing ?? {};
    if (!saved || text === null) return saved;
    const { problem, limit } = read(text);
    if (problem) return saved;
    return saved.map((category) =>
      category.id === editingId ? { ...category, budget: limit } : category,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `read` sólo depende de la moneda
  }, [saved, editing, currency]);

  return {
    /** Las categorías con el límite que se está escribiendo. */
    categories,
    editing,
    validate,
    commit,
    start: (id: string) => setEditing({ id, text: null }),
    change: (id: string, text: string) => setEditing({ id, text }),
    cancel: (id: string) => setEditing({ id, text: null }),
  };
}

export type LimitFields = Omit<
  ReturnType<typeof useLimitEditing>,
  "categories"
>;

function useSaveLimit() {
  const { getAll } = api.useUtils().useCategories;
  // De uno en uno: si dos cambios de la misma categoría salen juntos, podría
  // quedarse el primero.
  const { mutateAsync } = api.useCategories.update.useMutation({
    scope: { id: ID },
  });

  return async (
    { id, name, budget: previous }: CategoryWithStats,
    next: number | null,
  ) => {
    // El límite no depende del periodo: cambia en todas las listas guardadas.
    const show = (budget: number | null) =>
      getAll.setQueriesData(undefined, {}, (data) =>
        data?.result
          ? {
              ...data,
              result: data.result.map((category) =>
                category.id === id ? { ...category, budget } : category,
              ),
            }
          : data,
      );

    const save = (
      budget: number | null,
      before: number | null,
      notice: { message?: string; undo?: () => void },
    ) =>
      saveOptimistic({
        id: ID,
        show: () => show(budget),
        rollback: () => show(before),
        cancelReads: () => getAll.cancel(),
        send: () => mutateAsync({ id, budget }),
        ...notice,
      });

    // Al llenar varios seguidos, un aviso por cada uno taparía los campos de
    // abajo. Sólo quitarlo se avisa, porque el monto anterior se pierde.
    await save(
      next,
      previous,
      next === null
        ? {
            message: `${name} quedó sin límite`,
            undo: () =>
              void save(previous, null, { message: "Cambio deshecho" }),
          }
        : {},
    );
  };
}
