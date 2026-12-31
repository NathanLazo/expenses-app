"use client";

import { createContext, useContext, useMemo, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "~/components/common/confirm-dialog";
import { lazyForm } from "~/components/forms/lazy-form";
import type {
  IncomeDraft,
  IncomeSubmitValues,
} from "~/components/income/income-form";
import { ResponsiveModal } from "~/components/ui/responsive-modal";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useCreateParam } from "~/hooks/use-create-param";
import { errorMessage, withToasts } from "~/lib/api-errors";
import type { Income } from "~/lib/api-types";
import { freshColor } from "~/lib/colors";
import { formatIncomeTitle } from "~/lib/income";
import { api } from "~/trpc/react";

const IncomeForm = lazyForm(() =>
  import("~/components/income/income-form").then((module) => module.IncomeForm),
);

type IncomeDialogContextValue = {
  openCreate: (draft?: IncomeDraft) => void;
  openEdit: (income: Income) => void;
  requestDelete: (income: Income) => void;
};

const IncomeDialogContext = createContext<IncomeDialogContextValue | null>(
  null,
);

/**
 * Alta, edición y borrado de ingresos. Vive en el layout de la sección: la
 * pantalla de carga se desmonta cuando llega la página, y con ella se iría un
 * formulario ya abierto.
 */
export function IncomeDialogProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { canWrite } = useWorkspace();
  const utils = api.useUtils();
  // Se conserva al cerrar, para que el contenido no cambie durante la salida.
  const [form, setForm] = useState<{
    session: number;
    income?: Income;
    draft?: IncomeDraft;
  }>({ session: 0 });
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Income | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const closeForm = () => setIsFormOpen(false);

  const wasUsed = { enabled: form.session > 0 };
  const projects = api.useIncomes.getProjects.useQuery(undefined, wasUsed);
  const clients =
    api.useClients.getAll.useQuery(undefined, wasUsed).data?.result ?? [];
  const create = api.useIncomes.create.useMutation(
    withToasts({
      success: "Ingreso registrado",
      error: "No se pudo registrar el ingreso",
      onDone: closeForm,
    }),
  );
  const update = api.useIncomes.update.useMutation(
    withToasts({
      success: "Ingreso actualizado",
      error: "No se pudo actualizar el ingreso",
      onDone: closeForm,
    }),
  );
  const remove = api.useIncomes.delete.useMutation(
    withToasts({
      success: "Ingreso eliminado",
      error: "No se pudo eliminar el ingreso",
      onDone: () => {
        setIsDeleteOpen(false);
        closeForm();
      },
    }),
  );
  const createClient = api.useClients.create.useMutation();

  const addClient = async (name: string) => {
    try {
      const { result, message } = await createClient.mutateAsync({
        name,
        color: freshColor(clients),
      });
      if (!result) {
        toast.error(message);
        return null;
      }
      // El cliente nuevo aparece ya elegido, no un momento después.
      await utils.useClients.getAll.refetch(undefined, undefined, {
        cancelRefetch: false,
      });
      return result.id;
    } catch (error) {
      toast.error(errorMessage(error, "No se pudo crear el cliente"));
      return null;
    }
  };

  const value = useMemo<IncomeDialogContextValue>(() => {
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
      openEdit: (income) => guard(() => open({ income })),
      requestDelete: (income) =>
        guard(() => {
          setDeleting(income);
          setIsDeleteOpen(true);
        }),
    };
  }, [canWrite]);

  useCreateParam(() => value.openCreate());

  const { income } = form;
  const handleSubmit = (values: IncomeSubmitValues) =>
    income
      ? update.mutate({ id: income.id, ...values })
      : create.mutate(values);

  return (
    <IncomeDialogContext.Provider value={value}>
      {children}

      <ResponsiveModal
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        title={income ? "Editar ingreso" : "Nuevo ingreso"}
      >
        <IncomeForm
          key={form.session}
          clients={clients}
          onCreateClient={addClient}
          projects={projects.data?.result ?? []}
          income={income}
          draft={form.draft}
          onSubmit={handleSubmit}
          onCancel={closeForm}
          onDelete={income ? () => value.requestDelete(income) : undefined}
          isPending={create.isPending || update.isPending}
        />
      </ResponsiveModal>

      <ConfirmDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title="¿Eliminar este ingreso?"
        description={
          deleting ? (
            <>
              Se elimina{" "}
              <strong className="text-foreground font-medium">
                {formatIncomeTitle(deleting)}
              </strong>{" "}
              y no se puede recuperar.
            </>
          ) : null
        }
        confirmLabel="Eliminar ingreso"
        destructive
        isPending={remove.isPending}
        onConfirm={() => deleting && remove.mutate({ id: deleting.id })}
      />
    </IncomeDialogContext.Provider>
  );
}

export function useIncomeDialog() {
  const context = useContext(IncomeDialogContext);
  if (!context) throw new Error("Falta <IncomeDialogProvider />");
  return context;
}
