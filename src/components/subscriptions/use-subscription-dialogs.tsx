"use client";

import { Tags } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "~/components/common/confirm-dialog";
import { EmptyState } from "~/components/common/empty-state";
import {
  type SubscriptionDraft,
  SubscriptionForm,
  type SubscriptionSubmitValues,
} from "~/components/subscriptions/subscription-form";
import { Button } from "~/components/ui/button";
import { ModalBody, ResponsiveModal } from "~/components/ui/responsive-modal";
import { Skeleton } from "~/components/ui/skeleton";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { createHref } from "~/hooks/use-create-param";
import { errorMessage, withToasts } from "~/lib/api-errors";
import { isOkResult, type Subscription } from "~/lib/api-types";
import { api } from "~/trpc/react";

/** Alta, edición y borrado de suscripciones. Devuelve los diálogos ya armados
 *  para que la pantalla los ponga una sola vez. */
export function useSubscriptionDialogs(
  calendar: "off" | "disconnected" | "connected",
) {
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

  const open = useCallback(
    (next: { subscription?: Subscription; draft?: SubscriptionDraft }) => {
      if (!canWrite) {
        toast.error("El espacio está en modo lectura");
        return;
      }
      setForm(({ session }) => ({ ...next, session: session + 1 }));
      setIsFormOpen(true);
    },
    [canWrite],
  );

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

  const dialogs = (
    <>
      <ResponsiveModal
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        title={subscription ? "Editar suscripción" : "Nueva suscripción"}
      >
        {categories.isLoading ? (
          <ModalBody aria-hidden>
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-20 w-full" />
          </ModalBody>
        ) : items.length === 0 ? (
          <EmptyState
            icon={Tags}
            title="Primero crea una categoría"
            description="Cada cobro se registra como gasto en la categoría que elijas."
            action={
              <Button asChild size="sm" onClick={closeForm}>
                <Link href={createHref("/categories")}>Crear categoría</Link>
              </Button>
            }
          />
        ) : (
          <SubscriptionForm
            key={form.session}
            categories={items}
            subscription={subscription}
            draft={form.draft}
            calendar={calendar}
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
    </>
  );

  return {
    dialogs,
    openCreate: useCallback(
      (draft?: SubscriptionDraft) => open({ draft }),
      [open],
    ),
    openEdit: useCallback(
      (item: Subscription) => open({ subscription: item }),
      [open],
    ),
    requestDelete: useCallback((item: Subscription) => {
      setDeleting(item);
      setIsDeleteOpen(true);
    }, []),
  };
}
