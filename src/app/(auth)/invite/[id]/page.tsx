import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { auth } from "~/server/auth";
import { api } from "~/trpc/server";
import { InviteView } from "./invite-view";

export const metadata: Metadata = {
  title: "Invitación",
  robots: { index: false },
};

export default async function InvitePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth();
  if (!session) {
    redirect(`/login?volver=${encodeURIComponent(`/invite/${id}`)}`);
  }

  const { result, message } = await api.useMembers.getInvitation({ id });
  if (!result) throw new Error(message);

  return <InviteView invitation={result} email={session.user.email} />;
}
