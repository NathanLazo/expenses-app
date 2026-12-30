"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { z } from "zod";

import { signInErrorMessage } from "~/lib/auth-errors";
import { safeReturnTo } from "~/lib/return-to";
import { signIn, signOut } from "~/server/auth";

const emailInput = z.string().trim().toLowerCase().email().max(254);

export type EmailSignInState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "sent"; email: string; at: number };

export async function signInWithGoogle(formData: FormData) {
  await signIn("google", {
    redirectTo: safeReturnTo(formData.get("volver")),
  });
}

export async function signInWithEmail(
  _previous: EmailSignInState,
  formData: FormData,
): Promise<EmailSignInState> {
  const parsed = emailInput.safeParse(formData.get("email"));
  if (!parsed.success) {
    return { status: "error", message: "Escribe un correo válido" };
  }

  try {
    const target = (await signIn("resend", {
      email: parsed.data,
      redirect: false,
      redirectTo: safeReturnTo(formData.get("volver")),
    })) as string;

    // Auth.js no lanza cuando un callback rechaza el envío: regresa la URL de
    // error. La base sólo sirve para poder leer una ruta relativa.
    const error = new URL(target, "http://interno").searchParams.get("error");
    if (error) return { status: "error", message: signInErrorMessage(error) };

    return { status: "sent", email: parsed.data, at: Date.now() };
  } catch (error) {
    if (error instanceof AuthError) {
      return { status: "error", message: signInErrorMessage(error.type) };
    }
    throw error;
  }
}

export async function endSession() {
  await signOut({ redirect: false });
}

export async function signOutAction() {
  await endSession();
  redirect("/login");
}
