"use client";

import { useId, useState } from "react";
import { toast } from "sonner";

import { EmailText } from "~/components/common/email-text";
import { Panel } from "~/components/common/panel";
import { FormFooter } from "~/components/forms/form-footer";
import { PasswordInput } from "~/components/forms/password-input";
import { SettingRow } from "~/components/settings/setting-row";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { ModalBody, ResponsiveModal } from "~/components/ui/responsive-modal";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useDraft } from "~/hooks/use-draft";
import { errorMessage, saveOptimistic } from "~/lib/api-errors";
import { isOkResult } from "~/lib/api-types";
import { PASSWORD_MIN, passwordProblem } from "~/lib/password";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";

/** Lo que es de la persona y no del espacio. */
export function AccountSettings() {
  return (
    <Panel title="Tu cuenta">
      <div className="divide-y border-t">
        <NameSetting />
        <EmailSetting />
        <PasswordSetting />
      </div>
    </Panel>
  );
}

function useRename() {
  const utils = api.useUtils();
  const renameUser = api.useAccount.rename.useMutation({
    scope: { id: "cuenta" },
  });

  const rename = async (name: string, canUndo = true) => {
    const { getSession } = utils.useWorkspaces;
    const before = getSession.getData();
    const user = before?.result?.user;
    const previous = user?.name;

    await saveOptimistic({
      id: "cuenta",
      show: () =>
        getSession.setData(
          undefined,
          before?.result && user
            ? {
                ...before,
                result: { ...before.result, user: { ...user, name } },
              }
            : before,
        ),
      rollback: () => getSession.setData(undefined, before),
      cancelReads: () => getSession.cancel(),
      send: () => renameUser.mutateAsync({ name }),
      message: canUndo ? "Nombre guardado" : "Cambio deshecho",
      undo:
        canUndo && previous ? () => void rename(previous, false) : undefined,
    });
  };
  return rename;
}

function NameSetting() {
  const id = useId();
  const { user } = useWorkspace();
  const rename = useRename();
  const { error, onValueChange, ...field } = useDraft(
    user.name ?? "",
    (text) => {
      const name = text.trim();
      if (!name) return "Escribe tu nombre";
      if (name !== user.name) void rename(name);
      return null;
    },
  );

  return (
    <SettingRow
      label="Nombre"
      description="Así te ven las demás personas de tus espacios."
      htmlFor={id}
      descriptionId={`${id}-ayuda`}
    >
      <Input
        id={id}
        maxLength={60}
        autoComplete="name"
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-ayuda ${id}-error`}
        onChange={(event) => onValueChange(event.target.value)}
        {...field}
      />
      <p
        id={`${id}-error`}
        role="alert"
        className="text-destructive text-ui not-empty:mt-2"
      >
        {error}
      </p>
    </SettingRow>
  );
}

function EmailSetting() {
  const { user } = useWorkspace();
  return (
    <SettingRow
      label="Correo"
      description="Con él entras y recibes invitaciones."
    >
      <p className="text-ui font-medium @2xl:text-right">
        <EmailText>{user.email}</EmailText>
      </p>
    </SettingRow>
  );
}

function PasswordSetting() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <SettingRow
      label="Contraseña"
      description="Cámbiala si crees que alguien más la sabe."
    >
      <div className="flex @2xl:justify-end">
        <Button variant="outline" onClick={() => setIsOpen(true)}>
          Cambiar contraseña
        </Button>
      </div>
      <ResponsiveModal
        open={isOpen}
        onOpenChange={setIsOpen}
        title="Cambiar contraseña"
        description="Se cierra la sesión en tus otros dispositivos."
        className="sm:max-w-md"
      >
        <PasswordForm onDone={() => setIsOpen(false)} />
      </ResponsiveModal>
    </SettingRow>
  );
}

type Field = "current" | "next";

function PasswordForm({ onDone }: { onDone: () => void }) {
  const id = useId();
  const { user } = useWorkspace();
  const [values, setValues] = useState({ current: "", next: "" });
  const [problem, setProblem] = useState<{
    field: Field;
    message: string;
  } | null>(null);

  const change = api.useAccount.changePassword.useMutation({
    onSuccess: (data) => {
      if (isOkResult(data)) {
        toast.success("Contraseña cambiada");
        onDone();
        return;
      }
      setProblem({
        field: data.error === "VALIDATION_ERROR" ? "next" : "current",
        message: data.message,
      });
    },
    onError: (cause) =>
      toast.error(errorMessage(cause, "No se pudo cambiar la contraseña")),
  });

  const field = (name: Field) => ({
    id: `${id}-${name}`,
    value: values[name],
    onValueChange: (text: string) => {
      setValues((current) => ({ ...current, [name]: text }));
      setProblem(null);
    },
    problem: problem?.field === name ? problem.message : null,
  });

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (change.isPending) return;

        const weakness = passwordProblem(values.next, user.email);
        if (!values.current) {
          setProblem({
            field: "current",
            message: "Escribe tu contraseña actual",
          });
        } else if (weakness) {
          setProblem({ field: "next", message: weakness });
        } else {
          change.mutate(values);
        }
      }}
    >
      <ModalBody className="space-y-1">
        {/* Para que el gestor de contraseñas sepa de qué cuenta es. */}
        <input
          type="text"
          autoComplete="username"
          value={user.email}
          readOnly
          hidden
        />
        <PasswordRow
          label="Contraseña actual"
          autoComplete="current-password"
          {...field("current")}
        />
        <PasswordRow
          label="Contraseña nueva"
          autoComplete="new-password"
          help={`${PASSWORD_MIN} caracteres o más`}
          {...field("next")}
        />
      </ModalBody>
      <FormFooter
        submitLabel="Cambiar contraseña"
        isPending={change.isPending}
        onCancel={onDone}
      />
    </form>
  );
}

function PasswordRow({
  id,
  label,
  help,
  problem,
  onValueChange,
  ...input
}: {
  id: string;
  label: string;
  help?: string;
  problem: string | null;
  value: string;
  onValueChange: (text: string) => void;
  autoComplete: "current-password" | "new-password";
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <PasswordInput
        id={id}
        {...input}
        onChange={(event) => onValueChange(event.target.value)}
        aria-invalid={problem ? true : undefined}
        aria-describedby={`${id}-ayuda`}
      />
      <p
        id={`${id}-ayuda`}
        aria-live="polite"
        className={cn(
          "text-ui min-h-5",
          problem ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {problem ?? help}
      </p>
    </div>
  );
}
