import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { signInErrorMessage } from "~/lib/auth-errors";
import { safeReturnTo } from "~/lib/return-to";
import { buildRouteMetadata } from "~/lib/seo";
import { auth } from "~/server/auth";
import { signInMethods } from "~/server/auth/config";
import { LoginForm } from "./login-form";

export const metadata: Metadata = buildRouteMetadata({
  title: "Entrar",
  description:
    "Entra a Zen Expenses para llevar los gastos, ingresos y suscripciones de tu casa.",
  path: "/login",
});

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { volver, error, type } = await searchParams;
  const returnTo = safeReturnTo(volver);

  if (await auth()) redirect(returnTo);

  return (
    <LoginForm
      methods={signInMethods}
      returnTo={returnTo}
      isInvited={returnTo.startsWith("/invite/")}
      linkSent={type === "email"}
      error={typeof error === "string" ? signInErrorMessage(error) : null}
    />
  );
}
