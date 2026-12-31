"use client";

import { Tags } from "lucide-react";
import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "~/components/common/confirm-dialog";
import { EmptyState } from "~/components/common/empty-state";
import {
  type ExpenseDraft,
  ExpenseForm,
  type ExpenseSubmitValues,
} from "~/components/expenses/expense-form";
import { Button } from "~/components/ui/button";
import { ModalBody, ResponsiveModal } from "~/components/ui/responsive-modal";
import { Skeleton } from "~/components/ui/skeleton";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { createHref } from "~/hooks/use-create-param";
import { withToasts } from "~/lib/api-errors";
import type { ExpenseWithCategory } from "~/lib/api-types";
import { formatExpenseTitle } from "~/lib/format";
import { api } from "~/trpc/react";

type ExpenseDialogContextValue = {
  openCreate: (draft?: ExpenseDraft) => void;
  openEdit: (expense: ExpenseWithCategory) => void;
  requestDelete: (expense: ExpenseWithCategory) => void;
};

const ExpenseDialogContext = createContext<ExpenseDialogContextValue | null>(
  null,
);

/**
 * Punto único de alta, edición y borrado de gastos. Vive en el marco, así que
 * cualquier pantalla, la barra del teléfono o ⌘K abren el mismo formulario.
 */
export function ExpenseDialogProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { canWrite } = useWorkspace();
  // Lo que muestra el formulario se conserva al cerrar: si se borrara, el título
  // y los campos cambiarían a la vista durante la salida.
  const [form, setForm] = useState<{
    session: number;
    expense?: ExpenseWithCategory;
    draft?: ExpenseDraft;
  }>({ session: 0 });
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<ExpenseWithCategory | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const { data: categoriesResponse, isLoading } =
    api.useCategories.getAll.useQuery();
  const categories = categoriesResponse?.result ?? [];

  const closeForm = useCallback(() => setIsFormOpen(false), []);

  const createExpense = api.useExpenses.create.useMutation(
    withToasts({
      success: "Gasto registrado",
      error: "No se pudo registrar el gasto",
      onDone: closeForm,
    }),
  );
  const updateExpense = api.useExpenses.update.useMutation(
    withToasts({
      success: "Gasto actualizado",
      error: "No se pudo actualizar el gasto",
      onDone: closeForm,
    }),
  );
  const deleteExpense = api.useExpenses.delete.useMutation(
    withToasts({
      success: "Gasto eliminado",
      error: "No se pudo eliminar el gasto",
      onDone: () => {
        setIsDeleteOpen(false);
        closeForm();
      },
    }),
  );

  const value = useMemo<ExpenseDialogContextValue>(() => {
    const guard = (action: () => void) => {
      if (canWrite) action();
      else toast.error("El espacio está en modo lectura");
    };
    const open = (next: Omit<typeof form, "session">) => {
      setForm(({ session }) => ({ ...next, session: session + 1 }));
      setIsFormOpen(true);
    };

    return {
      openCreate: (draft) => guard(() => open({ draft })),
      openEdit: (expense) => guard(() => open({ expense })),
      requestDelete: (expense) =>
        guard(() => {
          setDeleting(expense);
          setIsDeleteOpen(true);
        }),
    };
  }, [canWrite]);

  const { expense } = form;
  const handleSubmit = (values: ExpenseSubmitValues) =>
    expense
      ? updateExpense.mutate({ id: expense.id, ...values })
      : createExpense.mutate(values);

  return (
    <ExpenseDialogContext.Provider value={value}>
      {children}

      <ResponsiveModal
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        title={expense ? "Editar gasto" : "Nuevo gasto"}
      >
        {isLoading ? (
          <ModalBody aria-hidden>
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-9 w-full" />
          </ModalBody>
        ) : categories.length === 0 ? (
          <EmptyState
            icon={Tags}
            title="Primero crea una categoría"
            description="Los gastos se organizan por categoría. Con una basta para empezar."
            action={
              <Button asChild size="sm" onClick={closeForm}>
                <Link href={createHref("/categories")}>Nueva categoría</Link>
              </Button>
            }
          />
        ) : (
          <ExpenseForm
            key={form.session}
            categories={categories}
            expense={expense}
            draft={form.draft}
            onSubmit={handleSubmit}
            onCancel={closeForm}
            onDelete={expense ? () => value.requestDelete(expense) : undefined}
            isPending={createExpense.isPending || updateExpense.isPending}
          />
        )}
      </ResponsiveModal>

      <ConfirmDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title="¿Eliminar este gasto?"
        description={
          deleting ? (
            <>
              Se elimina{" "}
              <strong className="text-foreground font-medium">
                {formatExpenseTitle(deleting)}
              </strong>{" "}
              y no se puede recuperar.
              {deleting.chargeOn
                ? " La suscripción sigue activa: sólo se quita este cobro."
                : null}
            </>
          ) : null
        }
        confirmLabel="Eliminar gasto"
        destructive
        isPending={deleteExpense.isPending}
        onConfirm={() => deleting && deleteExpense.mutate({ id: deleting.id })}
      />
    </ExpenseDialogContext.Provider>
  );
}

export function useExpenseDialog() {
  const context = useContext(ExpenseDialogContext);
  if (!context) throw new Error("Falta <ExpenseDialogProvider />");
  return context;
}
