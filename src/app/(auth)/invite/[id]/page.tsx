import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { accessHref } from "~/lib/return-to";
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
  const { result, message } = await api.useMembers.getInvitation({ id });
  if (!result) throw new Error(message);

  if (result.state === "signed-out") {
    const door = result.hasAccount ? "/login" : "/signup";
    redirect(accessHref(door, `/invite/${id}`));
  }
  return <InviteView invitation={result} />;
}
