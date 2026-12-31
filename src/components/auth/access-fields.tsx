"use client";

import { useRef, useState } from "react";

import { useProblem } from "~/components/auth/access-form";
import { PasswordInput } from "~/components/forms/password-input";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { suggestEmail } from "~/lib/email-typo";
import { PASSWORD_MIN } from "~/lib/password";
import { cn } from "~/lib/utils";

const INPUT_CLASS = "h-11 md:text-base";

/** El último correo escrito, para no repetirlo al pasar de una pantalla de
 *  acceso a otra. En el servidor nunca se escribe. */
let typedEmail = "";

/** Lo que comparten los campos: su nombre es también su `id`. */
function useField(name: "name" | "email" | "password") {
  const problem = useProblem(name);
  return {
    problem,
    input: {
      id: name,
      name,
      required: true,
      "aria-invalid": problem ? true : undefined,
      "aria-describedby": `${name}-ayuda`,
    },
  };
}

function Field({
  id,
  label,
  problem,
  help,
  aside,
  children,
}: {
  id: string;
  label: string;
  problem: string | null;
  help?: React.ReactNode;
  /** Enlace frente a la etiqueta. Va después del campo para no estorbar al
   *  pasar de uno a otro con Tab. */
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="relative space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {aside ? (
        <span className="text-ui absolute top-0 right-0 leading-none">
          {aside}
        </span>
      ) : null}
      {/* Alto fijo: el mensaje aparece sin mover lo de abajo. */}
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

export function NameField({ autoFocus }: { autoFocus?: boolean }) {
  const { problem, input } = useField("name");
  return (
    <Field id="name" label="Nombre" problem={problem}>
      <Input
        {...input}
        type="text"
        autoComplete="name"
        autoCapitalize="words"
        spellCheck={false}
        maxLength={60}
        autoFocus={autoFocus}
        className={INPUT_CLASS}
      />
    </Field>
  );
}

export function EmailField({
  autoComplete,
  invited,
  autoFocus,
}: {
  autoComplete: "username" | "email";
  /** El correo al que llegó la invitación, que no se puede cambiar. */
  invited?: string;
  autoFocus?: boolean;
}) {
  const { problem, input } = useField("email");
  const element = useRef<HTMLInputElement>(null);
  const [suggestion, setSuggestion] = useState<string | null>(null);

  const accept = (email: string) => {
    if (!element.current) return;
    element.current.value = email;
    // Escribirlo así no avisa a nadie.
    element.current.dispatchEvent(new Event("input", { bubbles: true }));
    element.current.focus();
  };

  return (
    <Field
      id="email"
      label="Correo"
      problem={problem}
      help={
        invited ? (
          "La invitación es sólo para este correo."
        ) : suggestion ? (
          <>
            ¿Quisiste decir{" "}
            <button
              type="button"
              className="text-foreground focus-visible:ring-ring/50 rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-[3px]"
              onClick={() => accept(suggestion)}
            >
              {suggestion}
            </button>
            ?
          </>
        ) : null
      }
    >
      <Input
        {...input}
        ref={element}
        type="email"
        inputMode="email"
        autoComplete={autoComplete}
        autoCapitalize="none"
        spellCheck={false}
        placeholder="tu@correo.com"
        autoFocus={autoFocus}
        defaultValue={invited ?? typedEmail}
        readOnly={Boolean(invited)}
        className={cn(
          INPUT_CLASS,
          invited && "bg-muted text-muted-foreground dark:bg-muted",
        )}
        onInput={() => setSuggestion(null)}
        onBlur={({ target }) => {
          if (invited) return;
          typedEmail = target.value;
          setSuggestion(suggestEmail(typedEmail));
        }}
      />
    </Field>
  );
}

export function PasswordField({
  label = "Contraseña",
  autoComplete,
  aside,
  autoFocus,
}: {
  label?: string;
  autoComplete: "current-password" | "new-password";
  aside?: React.ReactNode;
  autoFocus?: boolean;
}) {
  const { problem, input } = useField("password");
  return (
    <Field
      id="password"
      label={label}
      problem={problem}
      aside={aside}
      help={
        autoComplete === "new-password"
          ? `${PASSWORD_MIN} caracteres o más`
          : null
      }
    >
      <PasswordInput
        {...input}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        className={INPUT_CLASS}
      />
    </Field>
  );
}
