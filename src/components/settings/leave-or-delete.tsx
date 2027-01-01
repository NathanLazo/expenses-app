"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";

import { ConfirmDialog } from "~/components/common/confirm-dialog";
import { SettingRow } from "~/components/settings/setting-row";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
  ModalBody,
  ModalFooter,
  ResponsiveModal,
} from "~/components/ui/responsive-modal";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { errorMessage, withToasts } from "~/lib/api-errors";
import { isOkResult } from "~/lib/api-types";
import { leaveTo } from "~/lib/leave";
import { api } from "~/trpc/react";

/** La salida: quien es dueño borra el espacio, los demás se salen. */
export function LeaveOrDelete() {
  const { isOwner } = useWorkspace();
  return (
    <section className="surface">
      {isOwner ? <DeleteRow /> : <LeaveRow />}
    </section>
  );
}

function LeaveRow() {
  const { workspace } = useWorkspace();
  const [isOpen, setIsOpen] = useState(false);
  const leave = api.useMembers.leave.useMutation(
    withToasts({
      error: "No se pudo salir del espacio",
      onDone: () => leaveTo("/"),
    }),
  );

  return (
    <SettingRow
      label={`Salir de ${workspace.name}`}
      description="Dejas de ver sus movimientos. Lo que registraste se queda."
    >
      <div className="flex @2xl:justify-end">
        <Button variant="outline" onClick={() => setIsOpen(true)}>
          Salir del espacio
        </Button>
      </div>
      <ConfirmDialog
        open={isOpen}
        onOpenChange={setIsOpen}
        title={`¿Salir de ${workspace.name}?`}
        description={
          workspace.role === "ADMIN"
            ? "También se borran tus avisos de este espacio en Google Calendar y se cancelan las invitaciones pendientes. Para volver a entrar necesitas que te inviten."
            : "También se borran tus avisos de este espacio en Google Calendar. Para volver a entrar necesitas otra invitación."
        }
        confirmLabel="Salir del espacio"
        isPending={leave.isPending || leave.data?.status === 200}
        onConfirm={() => leave.mutate()}
        destructive
      />
    </SettingRow>
  );
}

function DeleteRow() {
  const { workspace } = useWorkspace();
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const remove = api.useWorkspaces.delete.useMutation({
    onSuccess: (data) =>
      isOkResult(data) ? leaveTo("/") : setError(data.message),
    onError: (cause) =>
      setError(errorMessage(cause, "No se pudo borrar. Inténtalo de nuevo.")),
  });
  const isPending = remove.isPending || remove.data?.status === 200;
  const isMatch = text.trim() === workspace.name;

  return (
    <SettingRow
      label={`Borrar ${workspace.name}`}
      description="Se borran los movimientos, suscripciones y recibos de todas las personas."
    >
      <div className="flex @2xl:justify-end">
        <Button
          variant="outline"
          className="text-destructive hover:text-destructive"
          onClick={() => {
            setText("");
            setError(null);
            setIsOpen(true);
          }}
        >
          Borrar espacio
        </Button>
      </div>

      <ResponsiveModal
        open={isOpen}
        onOpenChange={setIsOpen}
        title={`Borrar ${workspace.name}`}
        description="No se puede deshacer."
        className="sm:max-w-md"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (isMatch) remove.mutate({ confirmation: text });
          }}
        >
          <ModalBody>
            <p className="text-ui text-pretty">
              Se borran para siempre los gastos, ingresos, suscripciones,
              categorías y recibos del espacio, y nadie podrá volver a entrar.
            </p>
            <div className="space-y-2">
              <Label htmlFor="confirmar-borrado" className="leading-normal">
                <span>
                  Escribe{" "}
                  <span className="font-semibold select-text">
                    {workspace.name}
                  </span>{" "}
                  para confirmar
                </span>
              </Label>
              <Input
                id="confirmar-borrado"
                autoFocus
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  setError(null);
                }}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "error-borrado" : undefined}
              />
              {error ? (
                <p
                  id="error-borrado"
                  role="alert"
                  className="text-destructive text-ui"
                >
                  {error}
                </p>
              ) : null}
            </div>
          </ModalBody>
          <ModalFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={isPending}
              onClick={() => setIsOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={!isMatch || isPending}
            >
              {isPending ? <Loader2 className="animate-spin" /> : null}
              Borrar espacio
            </Button>
          </ModalFooter>
        </form>
      </ResponsiveModal>
    </SettingRow>
  );
}
