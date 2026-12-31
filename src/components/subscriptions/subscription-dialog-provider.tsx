"use client";

import { Tags } from "lucide-react";
import Link from "next/link";
import { createContext, useContext, useMemo, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "~/components/common/confirm-dialog";
import { EmptyState } from "~/components/common/empty-state";
import { FormSkeleton, lazyForm } from "~/components/forms/lazy-form";
import type {
  SubscriptionDraft,
  SubscriptionSubmitValues,
} from "~/components/subscriptions/subscription-form";
import { Button } from "~/components/ui/button";
import { ResponsiveModal } from "~/components/ui/responsive-modal";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { createHref, useCreateParam } from "~/hooks/use-create-param";
import { errorMessage, withToasts } from "~/lib/api-errors";
import { isOkResult, type Subscription } from "~/lib/api-types";
import { isCivilDate } from "~/lib/civil-date";
import { api } from "~/trpc/react";

const SubscriptionForm = lazyForm(() =>
  import("~/components/subscriptions/subscription-form").then(
    (module) => module.SubscriptionForm,
  ),
);

type SubscriptionDialogContextValue = {
  openCreate: (draft?: SubscriptionDraft) => void;
  openEdit: (subscription: Subscription) => void;
  requestDelete: (subscription: Subscription) => void;
};

const SubscriptionDialogContext =
  createContext<SubscriptionDialogContextValue | null>(null);

/**
 * Alta, edición y borrado de suscripciones. Vive en el layout de la sección: la
 * pantalla de carga se desmonta cuando llega la página, y con ella se iría un
 * formulario ya abierto.
 */
export function SubscriptionDialogProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { canWrite } = useWorkspace();
  // Se conserva al cerrar, para que el contenido no cambie durante la salida.
  const [form, setForm] = useState<{
    session: number;
    subscription?: Subscription;
    draft?: SubscriptionDraft;
  }>({ session: 0 });
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Subscription | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const categories = api.useCategories.getAll.useQuery();
  const calendar = api.useCalendar.getStatus.useQuery(undefined, {
    enabled: form.session > 0,
  }).data?.result;
  const create = api.useRecurring.create.useMutation();
  const update = api.useRecurring.update.useMutation();
  const setReminder = api.useRecurring.setReminder.useMutation();
  const removeReminder = api.useRecurring.removeReminder.useMutation();
  const remove = api.useRecurring.delete.useMutation(
    withToasts({
      success: "Suscripción eliminada",
      error: "No se pudo eliminar la suscripción",
      onDone: () => {
        setIsDeleteOpen(false);
        setIsFormOpen(false);
      },
    }),
  );

  const { subscription } = form;
  const isSaving =
    create.isPending ||
    update.isPending ||
    setReminder.isPending ||
    removeReminder.isPending;

  const value = useMemo<SubscriptionDialogContextValue>(() => {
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
      openEdit: (subscription) => guard(() => open({ subscription })),
      requestDelete: (subscription) =>
        guard(() => {
          setDeleting(subscription);
          setIsDeleteOpen(true);
        }),
    };
  }, [canWrite]);

  useCreateParam((params) => value.openCreate(draftFrom(params)));

  /** Primero la suscripción y después el aviso: el evento necesita que exista.
   *  Si sólo falla el aviso, lo demás ya quedó y se dice así. */
  const save = async ({ on, reminder, ...data }: SubscriptionSubmitValues) => {
    try {
      const saved = subscription
        ? await update.mutateAsync({ id: subscription.id, ...data, nextOn: on })
        : await create.mutateAsync({ ...data, firstOn: on });
      if (!isOkResult(saved) || !saved.result) {
        toast.error(saved.message);
        return;
      }

      const before = subscription?.reminder ?? null;
      const { id } = saved.result;
      const isSame =
        reminder?.byEmail === before?.byEmail &&
        reminder?.daysBefore.join() === before?.daysBefore.join();

      let hasReminderFailed = false;
      if (reminder && !isSame) {
        const response = await setReminder.mutateAsync({ id, ...reminder });
        hasReminderFailed =
          !isOkResult(response) || response.result?.syncStatus === "FAILED";
      } else if (!reminder && before) {
        await removeReminder.mutateAsync({ id });
      }

      setIsFormOpen(false);
      if (hasReminderFailed) {
        toast.warning("Se guardó, pero el aviso no llegó a Google Calendar");
      } else {
        toast.success(
          subscription ? "Suscripción actualizada" : "Suscripción registrada",
        );
      }
    } catch (error) {
      toast.error(errorMessage(error, "No se pudo guardar la suscripción"));
    }
  };

  const items = categories.data?.result ?? [];
  const closeForm = () => setIsFormOpen(false);

  return (
    <SubscriptionDialogContext.Provider value={value}>
      {children}

      <ResponsiveModal
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        title={subscription ? "Editar suscripción" : "Nueva suscripción"}
      >
        {categories.isLoading ? (
          <FormSkeleton />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Tags}
            title="Primero crea una categoría"
            description="Cada cobro se registra como gasto en la categoría que elijas."
            action={
              <Button asChild size="sm" onClick={closeForm}>
                <Link href={createHref("/categories")}>Nueva categoría</Link>
              </Button>
            }
          />
        ) : (
          <SubscriptionForm
            key={form.session}
            categories={items}
            subscription={subscription}
            draft={form.draft}
            calendar={
              !calendar?.isConfigured
                ? "off"
                : calendar.connection && !calendar.connection.needsReconnect
                  ? "connected"
                  : "disconnected"
            }
            onSubmit={(values) => void save(values)}
            onCancel={closeForm}
            isPending={isSaving}
          />
        )}
      </ResponsiveModal>

      <ConfirmDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title="¿Eliminar esta suscripción?"
        description={
          deleting ? (
            <>
              <strong className="text-foreground font-medium">
                {deleting.name}
              </strong>{" "}
              deja de generar gastos y se quitan sus avisos.
              {deleting.charged.count > 0
                ? " Lo que ya se registró se queda en tus gastos."
                : null}
            </>
          ) : null
        }
        confirmLabel="Eliminar suscripción"
        destructive
        isPending={remove.isPending}
        onConfirm={() => deleting && remove.mutate({ id: deleting.id })}
      />
    </SubscriptionDialogContext.Provider>
  );
}

/** Lo que trae "Volver recurrente" desde un gasto. */
function draftFrom(params: URLSearchParams): SubscriptionDraft {
  const amount = Number(params.get("monto"));
  const on = params.get("dia") ?? "";

  return {
    name: params.get("nombre")?.slice(0, 60) ?? undefined,
    amount: amount > 0 ? amount : undefined,
    categoryId: params.get("categoria") ?? undefined,
    on: isCivilDate(on) ? on : undefined,
  };
}

export function useSubscriptionDialog() {
  const context = useContext(SubscriptionDialogContext);
  if (!context) throw new Error("Falta <SubscriptionDialogProvider />");
  return context;
}
