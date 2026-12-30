import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { isBillingEnabled, isPlatformOwner } from "~/server/billing/config";
import { auth } from "~/server/auth";
import { api } from "~/trpc/server";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = {
  title: "Crea tu espacio",
  robots: { index: false },
};

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ nuevo?: string }>;
}) {
  const session = await auth();
  if (!session) redirect("/login");

  const { nuevo } = await searchParams;
  const [current, onboarding] = await Promise.all([
    api.useWorkspaces.getSession(),
    api.useWorkspaces.getOnboarding(),
  ]);

  const hasWorkspace = Boolean(current.result?.current);
  if (hasWorkspace && !nuevo) redirect("/");

  return (
    <OnboardingForm
      firstName={session.user.name?.trim().split(/\s+/)[0] ?? null}
      email={session.user.email}
      hasWorkspace={hasWorkspace}
      legacy={onboarding.result?.legacy ?? null}
      invitations={onboarding.result?.invitations ?? []}
      hasTrial={isBillingEnabled && !isPlatformOwner(session.user.email)}
    />
  );
}
