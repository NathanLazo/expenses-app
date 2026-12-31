import "server-only";

import { api } from "~/trpc/server";

/** Quien llega a entrar o a registrarse desde el enlace de una invitación. */
export type Guest = NonNullable<Awaited<ReturnType<typeof readGuest>>>;

export async function readGuest(returnTo: string) {
  const id = /^\/invite\/([\w-]+)$/.exec(returnTo)?.[1];
  if (!id) return null;

  const { result } = await api.useMembers.getInvitation({ id });
  if (result?.state !== "signed-out") return null;
  const { email, workspaceName, inviterName } = result;
  return { email, workspaceName, inviterName: inviterName ?? "Alguien" };
}
