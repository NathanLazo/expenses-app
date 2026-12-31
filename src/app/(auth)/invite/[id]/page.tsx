import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { accessHref } from "~/lib/return-to";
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
  const path = `/invite/${id}`;

  const [session, { result, message }] = await Promise.all([
    auth(),
    api.useMembers.getInvitation({ id }),
  ]);
  if (!result) throw new Error(message);
  if (result.state === "signed-out") {
    redirect(accessHref(result.hasAccount ? "/login" : "/signup", path));
  }

  return (
    <InviteView
      invitation={result}
      path={path}
      email={session?.user.email ?? null}
    />
  );
}
