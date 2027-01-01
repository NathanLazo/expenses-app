import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { readGuest } from "~/app/(auth)/guest";
import { safeReturnTo } from "~/lib/return-to";
import { buildRouteMetadata } from "~/lib/seo";
import { auth } from "~/server/auth";
import { isEmailConfigured } from "~/server/email/messages";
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
  searchParams: Promise<{ volver?: string | string[] }>;
}) {
  const returnTo = safeReturnTo((await searchParams).volver);
  if (await auth()) redirect(returnTo);

  return (
    <LoginForm
      guest={await readGuest(returnTo)}
      returnTo={returnTo}
      canReset={isEmailConfigured()}
    />
  );
}
