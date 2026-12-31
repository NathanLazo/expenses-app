import type { PrismaClient } from "@prisma/client";
import type { Session } from "next-auth";

import type { WorkspaceAccess } from "~/lib/plan";
import { WORKSPACE_HEADER } from "~/lib/shown-workspace";
import { resolveAccess } from "~/server/billing/access";

export type WorkspaceRole = "OWNER" | "ADMIN" | "MEMBER";

/** Quién hace la petición y sobre qué espacio. Sale siempre de la sesión: el
 *  cliente nunca manda `workspaceId`, `userId` ni rol. */
export interface Viewer {
  userId: string;
  sessionId: string;
  email: string;
  workspaceId: string;
  workspaceName: string;
  ownerId: string;
  role: WorkspaceRole;
  timeZone: string | null;
  access: WorkspaceAccess;
}

export async function resolveViewer(
  db: PrismaClient,
  session: Session,
): Promise<Viewer | null> {
  const userId = session.user.id;

  const memberships = await db.membership.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: {
      role: true,
      workspace: {
        select: {
          id: true,
          name: true,
          ownerId: true,
          owner: { select: { email: true, trialEndsAt: true } },
          billing: { select: { status: true } },
          settings: { select: { timeZone: true } },
        },
      },
    },
  });

  // Que el espacio activo de la sesión salga de esta lista es lo que lo
  // autoriza: si a alguien lo quitan del espacio, deja de encontrarse aquí en
  // la siguiente petición aunque su sesión siga apuntando a él.
  const current =
    memberships.find(({ workspace }) => {
      return workspace.id === session.activeWorkspaceId;
    }) ??
    memberships.find(({ workspace }) => workspace.ownerId === userId) ??
    memberships[0];

  if (!current) return null;

  const { workspace } = current;

  return {
    userId,
    sessionId: session.sessionId,
    email: session.user.email,
    workspaceId: workspace.id,
    workspaceName: workspace.name,
    ownerId: workspace.ownerId,
    role: workspace.ownerId === userId ? "OWNER" : current.role,
    timeZone: workspace.settings?.timeZone ?? null,
    access: resolveAccess({
      ownerEmail: workspace.owner.email,
      trialEndsAt: workspace.owner.trialEndsAt,
      subscriptionStatus: workspace.billing?.status,
    }),
  };
}

export const canManage = (role: WorkspaceRole) => role !== "MEMBER";

/** ¿La petición viene de una página que se cargó con otro espacio? */
export function isStalePage(headers: Headers, { workspaceId }: Viewer) {
  const shown = headers.get(WORKSPACE_HEADER);
  return shown !== null && shown !== workspaceId;
}

export const STALE_PAGE_MESSAGE = "Abriste otro espacio en otra pestaña";
