"use client";

import { useRef, useState } from "react";

import { useProblem } from "~/components/auth/access-form";
import { Field, fieldProps } from "~/components/forms/field";
import { PasswordInput } from "~/components/forms/password-input";
import { Input } from "~/components/ui/input";
import { suggestEmail } from "~/lib/email-typo";
import { PASSWORD_MIN } from "~/lib/password";

const INPUT_CLASS = "h-11 md:text-base";

/** El último correo escrito, para no repetirlo al pasar de una pantalla de
 *  acceso a otra. En el servidor nunca se escribe. */
let typedEmail = "";

/** Lo que comparten los campos: su nombre es también su `id`. */
function useField(name: "name" | "email" | "password") {
  const problem = useProblem(name);
  return {
    problem,
    input: { ...fieldProps(name, problem), name, required: true },
  };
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
  invitedAs,
  autoFocus,
}: {
  autoComplete: "username" | "email";
  /** Pista del correo invitado, el único que puede aceptar. */
  invitedAs?: string;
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
        suggestion ? (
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
        ) : invitedAs ? (
          `La invitación es para ${invitedAs}`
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
        defaultValue={typedEmail}
        className={INPUT_CLASS}
        onInput={() => setSuggestion(null)}
        onBlur={({ target }) => {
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
