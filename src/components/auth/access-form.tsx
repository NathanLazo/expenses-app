"use client";

import { Loader2 } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import {
  createContext,
  useActionState,
  useContext,
  useState,
  useTransition,
} from "react";

import type {
  AccessAction,
  AccessField,
  AccessState,
} from "~/app/(auth)/actions";
import { Button } from "~/components/ui/button";
import { passwordProblem } from "~/lib/password";

type Problem = Extract<AccessState, { status: "problem" }>;

const inputIn = (form: HTMLFormElement | null, name: string) => {
  const input = form?.elements.namedItem(name);
  return input instanceof HTMLInputElement ? input : null;
};

function messageFor({
  name,
  value,
  validity,
  autocomplete,
  form,
}: HTMLInputElement) {
  switch (name as AccessField) {
    case "name":
      return value.trim() ? null : "Escribe tu nombre";
    case "email":
      return validity.valid ? null : "Escribe un correo válido";
    case "password":
      if (!value) return "Escribe tu contraseña";
      return autocomplete === "new-password"
        ? passwordProblem(value, inputIn(form, "email")?.value)
        : null;
    default:
      return null;
  }
}

/** Lo que se puede corregir sin preguntarle al servidor. */
function problemIn(input: HTMLInputElement): Problem | null {
  const message = messageFor(input);
  return message
    ? { status: "problem", field: input.name as AccessField, message }
    : null;
}

/** El primer campo por corregir. */
const firstProblem = (form: HTMLFormElement, { skipEmpty = false } = {}) =>
  Array.from(form.querySelectorAll("input"))
    .filter(({ value }) => value || !skipEmpty)
    .map(problemIn)
    .find(Boolean);

/** De correo y contraseña, cuántos ya están bien. */
export const countReady = (form: HTMLFormElement) =>
  ["email", "password"].filter((name) => {
    const input = inputIn(form, name);
    return input && !problemIn(input);
  }).length;

function focusProblem(form: HTMLFormElement, { field }: Problem) {
  const input = inputIn(form, field);
  input?.focus();
  // No se ve qué letra falla: se vuelve a escribir completa.
  if (field === "password") input?.select();
}

/** Envía un formulario de acceso y guarda lo que respondió. */
export function useAccess(action: AccessAction) {
  // Sólo atiende lo que se envía antes de que cargue el JavaScript. Después
  // React vaciaría los campos con cada respuesta.
  const [early, submitEarly] = useActionState(action, null);
  const [state, setState] = useState(early);
  const [isPending, startTransition] = useTransition();

  const submit = (form: HTMLFormElement) =>
    startTransition(async () => {
      let answer: AccessState;
      try {
        answer = await action(null, new FormData(form));
      } catch (cause) {
        // Así avisa Next que hay que ir a otra pantalla.
        unstable_rethrow(cause);
        answer = {
          status: "problem",
          field: "form",
          message:
            "No hubo respuesta. Revisa tu conexión e inténtalo de nuevo.",
        };
      }
      startTransition(() => setState(answer));
      if (answer?.status === "problem") focusProblem(form, answer);
    });

  return { state, setState, isPending, submit, submitEarly };
}

const StateContext = createContext<AccessState>(null);

/** Lo que hay que corregir en un campo, o en ninguno en particular. */
export function useProblem(field: Problem["field"]) {
  const state = useContext(StateContext);
  return state?.status === "problem" && state.field === field
    ? state.message
    : null;
}

type AccessFormProps = Pick<React.ComponentProps<"form">, "ref"> & {
  access: ReturnType<typeof useAccess>;
  submitLabel: string;
  /** Al salir de un campo y al enviar, no con cada letra. */
  onSettle?: (form: HTMLFormElement) => void;
  /** Campos de `access-fields`. */
  children: React.ReactNode;
};

export function AccessForm({
  ref,
  access,
  submitLabel,
  onSettle,
  children,
}: AccessFormProps) {
  const { state, setState, isPending, submit, submitEarly } = access;

  return (
    <StateContext.Provider value={state}>
      <form
        ref={ref}
        noValidate
        action={submitEarly}
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (isPending) return;

          const form = event.currentTarget;
          onSettle?.(form);
          const problem = firstProblem(form);
          if (problem) {
            setState(problem);
            focusProblem(form, problem);
          } else {
            submit(form);
          }
        }}
        onInput={({ currentTarget, target }) => {
          const flagged =
            state?.status === "problem"
              ? inputIn(currentTarget, state.field)
              : null;
          // Lo que falta corregir en otro campo sigue a la vista.
          if (!flagged || flagged === target || !problemIn(flagged)) {
            setState(null);
          }
        }}
        onBlur={({ currentTarget }) => {
          onSettle?.(currentTarget);
          const problem = firstProblem(currentTarget, { skipEmpty: true });
          if (problem) setState(problem);
        }}
      >
        {children}
        <div>
          {/* `aria-disabled` y no `disabled`, que le quitaría el foco. */}
          <Button
            type="submit"
            aria-disabled={isPending}
            className="relative h-11 w-full text-base aria-disabled:opacity-50 aria-disabled:active:scale-100"
          >
            {submitLabel}
            {isPending ? (
              <Loader2 className="absolute right-4 animate-spin" />
            ) : null}
          </Button>
          <FormProblem />
        </div>
      </form>
    </StateContext.Provider>
  );
}

function FormProblem() {
  const problem = useProblem("form");
  return (
    <p role="alert" className="text-destructive text-ui mt-2 min-h-5">
      {problem}
    </p>
  );
}
