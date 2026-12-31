"use client";

import { createContext, useContext, useMemo, useState } from "react";
import { toast } from "sonner";

import type { CategorySubmitValues } from "~/components/categories/category-form";
import { DeleteCategoryDialog } from "~/components/categories/delete-category-dialog";
import { lazyForm } from "~/components/forms/lazy-form";
import { ResponsiveModal } from "~/components/ui/responsive-modal";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useCreateParam } from "~/hooks/use-create-param";
import { withToasts } from "~/lib/api-errors";
import type { CategoryHistory, CategoryWithStats } from "~/lib/api-types";
import { freshColor } from "~/lib/colors";
import { averageByCategory, spentInCycle } from "~/lib/reports";
import { api } from "~/trpc/react";

const CategoryForm = lazyForm(() =>
  import("~/components/categories/category-form").then(
    (module) => module.CategoryForm,
  ),
);

type CategoryDialogContextValue = {
  openCreate: () => void;
  /** Con `history`, el formulario enseña cuánto se gastó en cada mes. */
  openEdit: (
    category: CategoryWithStats,
    history?: CategoryHistory | null,
  ) => void;
  requestDelete: (category: CategoryWithStats) => void;
};

const CategoryDialogContext = createContext<CategoryDialogContextValue | null>(
  null,
);

/**
 * Alta, edición y borrado de categorías. Vive en el layout de la sección: la
 * pantalla de carga se desmonta cuando llega la página, y con ella se iría un
 * formulario ya abierto.
 */
export function CategoryDialogProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { canWrite } = useWorkspace();
  // Se conservan al cerrar, para que el contenido no cambie durante la salida.
  const [form, setForm] = useState<{
    session: number;
    category?: CategoryWithStats;
    history?: CategoryHistory | null;
  }>({ session: 0 });
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [deletion, setDeletion] = useState<{
    session: number;
    category?: CategoryWithStats;
  }>({ session: 0 });
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const categories = api.useCategories.getAll.useQuery().data?.result ?? [];

  const closeForm = () => setIsFormOpen(false);

  const create = api.useCategories.create.useMutation(
    withToasts({
      success: "Categoría creada",
      error: "No se pudo crear la categoría",
      onDone: closeForm,
    }),
  );
  const update = api.useCategories.update.useMutation(
    withToasts({
      success: "Categoría actualizada",
      error: "No se pudo actualizar la categoría",
      onDone: closeForm,
    }),
  );
  const remove = api.useCategories.delete.useMutation(
    withToasts({
      success: "Categoría eliminada",
      error: "No se pudo eliminar la categoría",
      onDone: () => {
        setIsDeleteOpen(false);
        closeForm();
      },
    }),
  );

  const value = useMemo<CategoryDialogContextValue>(() => {
    const guard = (action: () => void) => {
      if (canWrite) action();
      else toast.error("El espacio está en modo lectura");
    };
    const open = (next: Omit<typeof form, "session">) => {
      setForm(({ session }) => ({ ...next, session: session + 1 }));
      setIsFormOpen(true);
    };

    return {
      openCreate: () => guard(() => open({})),
      openEdit: (category, history) => guard(() => open({ category, history })),
      requestDelete: (category) =>
        guard(() => {
          setDeletion(({ session }) => ({ category, session: session + 1 }));
          setIsDeleteOpen(true);
        }),
    };
  }, [canWrite]);

  useCreateParam(value.openCreate);

  const { category } = form;
  const history = form.history ?? [];
  const deleting = deletion.category;
  const handleSubmit = (values: CategorySubmitValues) =>
    category
      ? update.mutate({ id: category.id, ...values })
      : create.mutate(values);

  return (
    <CategoryDialogContext.Provider value={value}>
      {children}

      <ResponsiveModal
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        title={category ? "Editar categoría" : "Nueva categoría"}
      >
        <CategoryForm
          key={form.session}
          category={category}
          color={freshColor(categories)}
          cycles={
            category
              ? history.map((cycle) => ({
                  month: cycle.month,
                  label: cycle.label,
                  total: spentInCycle(cycle, category.id),
                }))
              : []
          }
          average={
            (category && averageByCategory(history).get(category.id)) ?? 0
          }
          onSubmit={handleSubmit}
          onCancel={closeForm}
          onDelete={category ? () => value.requestDelete(category) : undefined}
          isPending={create.isPending || update.isPending}
        />
      </ResponsiveModal>

      {deleting ? (
        <DeleteCategoryDialog
          key={deletion.session}
          open={isDeleteOpen}
          onOpenChange={setIsDeleteOpen}
          category={deleting}
          others={categories.filter(({ id }) => id !== deleting.id)}
          isPending={remove.isPending}
          onConfirm={(moveTo) => remove.mutate({ id: deleting.id, moveTo })}
        />
      ) : null}
    </CategoryDialogContext.Provider>
  );
}

export function useCategoryDialog() {
  const context = useContext(CategoryDialogContext);
  if (!context) throw new Error("Falta <CategoryDialogProvider />");
  return context;
}
