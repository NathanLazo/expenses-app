"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { safeReturnTo } from "~/lib/return-to";
import { respond, type ErrorCode } from "~/server/api/contract";
import { signOut } from "~/server/auth";
import {
  requestPasswordReset,
  resetPassword,
  signIn,
  signUp,
} from "~/server/auth/accounts";
import { emailInput, nameInput, passwordInput } from "~/server/auth/inputs";
import { openSession, type ProvenAccount } from "~/server/auth/session";
import { db } from "~/server/db";

export type AccessField = "name" | "email" | "password";

/** Lo que responde un formulario de acceso. Entrar no responde nada: lleva a
 *  otra pantalla. */
export type AccessState =
  | {
      status: "problem";
      /** Dónde se corrige; `form` si no es de ningún campo. */
      field: AccessField | "form";
      message: string;
    }
  | { status: "sent"; email: string }
  | null;

export type AccessAction = (
  previous: AccessState,
  formData: FormData,
) => Promise<AccessState>;

const FIELD_BY_ERROR: Partial<Record<ErrorCode, AccessField>> = {
  UNAUTHORIZED: "password",
  VALIDATION_ERROR: "password",
  CONFLICT: "email",
};

const loginInput = z.object({ email: emailInput, password: passwordInput });
const signUpInput = loginInput.extend({ name: nameInput });
const resetRequestInput = z.object({ email: emailInput });
const resetInput = z.object({
  token: z.string().catch(""),
  password: passwordInput,
});

type Problem = Extract<AccessState, { status: "problem" }>;

/** Valida el formulario y ejecuta la tarea. */
async function attempt<Schema extends z.ZodTypeAny, Result>(
  schema: Schema,
  formData: FormData,
  failure: string,
  task: (input: z.output<Schema>) => Promise<Result>,
): Promise<{ problem: Problem } | { problem: null; result: Result }> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const [issue] = parsed.error.issues;
    return {
      problem: {
        status: "problem",
        field: (issue?.path[0] ?? "form") as Problem["field"],
        message: issue?.message ?? failure,
      },
    };
  }

  const answer = await respond({ ok: "", error: failure }, () =>
    task(parsed.data as z.output<Schema>),
  );
  if (answer.error !== null) {
    const { error, message } = answer;
    const field = FIELD_BY_ERROR[error];
    return {
      problem: {
        status: "problem",
        field: field && formData.has(field) ? field : "form",
        message,
      },
    };
  }
  return { problem: null, result: answer.result };
}

/** Comprueba quién es, abre su sesión y lo lleva a donde iba. */
async function enter<Schema extends z.ZodTypeAny>(
  schema: Schema,
  formData: FormData,
  failure: string,
  identify: (input: z.output<Schema>) => Promise<ProvenAccount>,
): Promise<AccessState> {
  const attempted = await attempt(schema, formData, failure, async (input) => {
    const account = await identify(input);
    await openSession(db, account);
    return landingFor(account.id, safeReturnTo(formData.get("volver")));
  });
  return attempted.problem ?? redirect(attempted.result);
}

/** Quien no tiene espacio va directo a crearlo: la app lo mandaría ahí de todos
 *  modos, pero después de dejar la pantalla en blanco. */
async function landingFor(userId: string, returnTo: string) {
  if (returnTo.startsWith("/invite/")) return returnTo;
  const membership = await db.membership.findFirst({
    where: { userId },
    select: { id: true },
  });
  return membership ? returnTo : "/onboarding";
}

/** En Vercel este encabezado lo escribe su proxy, no quien hace la petición. */
const clientIp = async () =>
  (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;

export async function login(_previous: AccessState, formData: FormData) {
  return enter(
    loginInput,
    formData,
    "No se pudo entrar. Inténtalo de nuevo.",
    async (input) => signIn(db, input, await clientIp()),
  );
}

export async function register(_previous: AccessState, formData: FormData) {
  return enter(
    signUpInput,
    formData,
    "No se pudo crear la cuenta. Inténtalo de nuevo.",
    async (input) => signUp(db, input, await clientIp()),
  );
}

export async function finishReset(_previous: AccessState, formData: FormData) {
  return enter(
    resetInput,
    formData,
    "No se pudo cambiar la contraseña. Inténtalo de nuevo.",
    (input) => resetPassword(db, input),
  );
}

export async function askForReset(
  _previous: AccessState,
  formData: FormData,
): Promise<AccessState> {
  const attempted = await attempt(
    resetRequestInput,
    formData,
    "No se pudo mandar el correo. Inténtalo de nuevo.",
    async ({ email }) => {
      await requestPasswordReset(db, email, await clientIp());
      return email;
    },
  );
  return attempted.problem ?? { status: "sent", email: attempted.result };
}

export async function endSession() {
  await signOut({ redirect: false });
}
