"use client";

import { ChevronRight, Plus, Users } from "lucide-react";
import { useState } from "react";

import { CategoryIcon } from "~/components/common/category-icon";
import { ConfirmDialog } from "~/components/common/confirm-dialog";
import { EmptyState } from "~/components/common/empty-state";
import { ROW_CLASS, RowTitle } from "~/components/common/list-row";
import { lazyForm } from "~/components/forms/lazy-form";
import { Button } from "~/components/ui/button";
import { ModalFooter, ResponsiveModal } from "~/components/ui/responsive-modal";
import { withToasts } from "~/lib/api-errors";
import type { ClientWithTotals } from "~/lib/api-types";
import { freshColor } from "~/lib/colors";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";

const ClientForm = lazyForm(() =>
  import("~/components/income/client-form").then((module) => module.ClientForm),
);

type View = { name: "list" } | { name: "form"; client?: ClientWithTotals };

const countOf = (count: number) =>
  count === 1 ? "1 ingreso" : `${count} ingresos`;

const keptIncomes = (count: number) =>
  count === 0
    ? null
    : count === 1
      ? " Su ingreso se conserva, sin cliente."
      : ` Sus ${count} ingresos se conservan, sin cliente.`;

/** Los clientes del espacio. Elegir uno abre su formulario aquí mismo. */
export function ClientsDialog({
  open,
  onOpenChange,
  clients,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clients: ClientWithTotals[];
}) {
  const [view, setView] = useState<View>({ name: "list" });
  // Se conserva al cerrar, para que el aviso no se vacíe durante la salida.
  const [deleting, setDeleting] = useState<ClientWithTotals | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const utils = api.useUtils();

  const showList = () => setView({ name: "list" });
  /** Vuelve cuando la lista ya trae el cambio, no un momento antes. */
  const showFreshList = async () => {
    await utils.useClients.getAll.invalidate();
    showList();
  };
  const editing = view.name === "form" ? view.client : undefined;

  const create = api.useClients.create.useMutation(
    withToasts({
      success: "Cliente creado",
      error: "No se pudo crear el cliente",
      onDone: showFreshList,
    }),
  );
  const update = api.useClients.update.useMutation(
    withToasts({
      success: "Cliente actualizado",
      error: "No se pudo actualizar el cliente",
      onDone: showFreshList,
    }),
  );
  const remove = api.useClients.delete.useMutation(
    withToasts({
      success: "Cliente eliminado",
      error: "No se pudo eliminar el cliente",
      onDone: async () => {
        await showFreshList();
        setIsDeleteOpen(false);
      },
    }),
  );

  const title =
    view.name === "list"
      ? "Clientes"
      : editing
        ? "Editar cliente"
        : "Nuevo cliente";

  return (
    <>
      <ResponsiveModal open={open} onOpenChange={onOpenChange} title={title}>
        {view.name === "form" ? (
          <ClientForm
            client={editing}
            color={freshColor(clients)}
            isPending={create.isPending || update.isPending}
            onSubmit={(values) =>
              editing
                ? update.mutate({ id: editing.id, ...values })
                : create.mutate(values)
            }
            onCancel={showList}
            onDelete={
              editing
                ? () => {
                    setDeleting(editing);
                    setIsDeleteOpen(true);
                  }
                : undefined
            }
          />
        ) : (
          <>
            {clients.length > 0 ? (
              <ul className="divide-y">
                {clients.map((client) => (
                  <li key={client.id} className={cn(ROW_CLASS, "flex md:px-6")}>
                    <CategoryIcon
                      icon={client.icon}
                      color={client.color}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <RowTitle
                        onOpen={() => setView({ name: "form", client })}
                      >
                        {client.name}
                      </RowTitle>
                      {client.notes ? (
                        <p className="text-muted-foreground truncate text-xs">
                          {client.notes}
                        </p>
                      ) : null}
                    </div>
                    <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                      {countOf(client._count.incomes)}
                    </span>
                    <ChevronRight
                      aria-hidden
                      className="text-muted-foreground size-4 shrink-0"
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={Users}
                title="Todavía no hay clientes"
                description="Con ellos sabes de dónde viene cada peso y quién te paga más."
              />
            )}
            <ModalFooter>
              <Button
                className="max-md:h-11 max-md:flex-1"
                onClick={() => setView({ name: "form" })}
              >
                <Plus />
                Nuevo cliente
              </Button>
            </ModalFooter>
          </>
        )}
      </ResponsiveModal>

      <ConfirmDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title="¿Eliminar este cliente?"
        description={
          deleting ? (
            <>
              Se elimina{" "}
              <strong className="text-foreground font-medium">
                {deleting.name}
              </strong>
              .{keptIncomes(deleting._count.incomes)}
            </>
          ) : null
        }
        confirmLabel="Eliminar cliente"
        destructive
        isPending={remove.isPending}
        onConfirm={() => deleting && remove.mutate({ id: deleting.id })}
      />
    </>
  );
}
