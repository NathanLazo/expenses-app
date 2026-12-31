import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { readGuest } from "~/app/(auth)/guest";
import { safeReturnTo } from "~/lib/return-to";
import { buildRouteMetadata } from "~/lib/seo";
import { auth } from "~/server/auth";
import { isBillingEnabled } from "~/server/billing/config";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = buildRouteMetadata({
  title: "Crear cuenta",
  description:
    "Crea tu cuenta de Zen Expenses y lleva los gastos de tu casa con quien vives.",
  path: "/signup",
});

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ volver?: string | string[] }>;
}) {
  const returnTo = safeReturnTo((await searchParams).volver);
  if (await auth()) redirect(returnTo);

  return (
    <SignupForm
      guest={await readGuest(returnTo)}
      returnTo={returnTo}
      hasTrial={isBillingEnabled}
    />
  );
}
