"use client";

import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import { EmailText } from "~/components/common/email-text";
import { Panel } from "~/components/common/panel";
import { Field, fieldProps } from "~/components/forms/field";
import { FormFooter } from "~/components/forms/form-footer";
import { PasswordInput } from "~/components/forms/password-input";
import { SettingRow } from "~/components/settings/setting-row";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { ModalBody, ResponsiveModal } from "~/components/ui/responsive-modal";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useDraft } from "~/hooks/use-draft";
import { errorMessage, saveOptimistic } from "~/lib/api-errors";
import { isOkResult } from "~/lib/api-types";
import { PASSWORD_MIN, passwordProblem } from "~/lib/password";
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

function PasswordForm({ onDone }: { onDone: () => void }) {
  const id = useId();
  const { user } = useWorkspace();
  const form = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState({ current: "", next: "" });
  const [problem, setProblem] = useState<{
    field: keyof typeof values;
    message: string;
  } | null>(null);

  const reject = (field: keyof typeof values, message: string) => {
    setProblem({ field, message });
    const input = form.current?.elements.namedItem(field);
    if (input instanceof HTMLInputElement) input.select();
  };

  const change = api.useAccount.changePassword.useMutation({
    onSuccess: (data) => {
      if (isOkResult(data)) {
        toast.success("Contraseña cambiada");
        onDone();
        return;
      }
      reject(
        data.error === "VALIDATION_ERROR" ? "next" : "current",
        data.message,
      );
    },
    onError: (cause) =>
      toast.error(errorMessage(cause, "No se pudo cambiar la contraseña")),
  });

  const passwordField = (
    name: keyof typeof values,
    label: string,
    help?: string,
  ) => {
    const fieldId = `${id}-${name}`;
    const message = problem?.field === name ? problem.message : null;
    return (
      <Field id={fieldId} label={label} problem={message} help={help}>
        <PasswordInput
          {...fieldProps(fieldId, message)}
          name={name}
          autoComplete={name === "next" ? "new-password" : "current-password"}
          value={values[name]}
          onChange={({ target }) => {
            setValues((current) => ({ ...current, [name]: target.value }));
            setProblem(null);
          }}
        />
      </Field>
    );
  };

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (change.isPending) return;

        const weakness = passwordProblem(values.next, user.email);
        if (!values.current) reject("current", "Escribe tu contraseña actual");
        else if (weakness) reject("next", weakness);
        else change.mutate(values);
      }}
    >
      <ModalBody className="space-y-3">
        {/* Para que el gestor de contraseñas sepa de qué cuenta es. */}
        <input
          type="text"
          autoComplete="username"
          value={user.email}
          readOnly
          hidden
        />
        {passwordField("current", "Contraseña actual")}
        {passwordField(
          "next",
          "Contraseña nueva",
          `${PASSWORD_MIN} caracteres o más`,
        )}
      </ModalBody>
      <FormFooter
        submitLabel="Cambiar contraseña"
        isPending={change.isPending}
        onCancel={onDone}
      />
    </form>
  );
}
