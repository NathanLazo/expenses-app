import type { MemberRole, PrismaClient } from "@prisma/client";
import type { Session } from "next-auth";

import { INVITATION_DAYS, MAX_SEATS } from "~/lib/plan";
import { DomainError, notFound } from "~/server/api/contract";
import { appUrl } from "~/server/app-url";
import { DAY, fingerprint, hasRoom, MINUTE } from "~/server/counters";
import { isEmailConfigured, sendInvitation } from "~/server/email/messages";
import type { Viewer, WorkspaceRole } from "./viewer";

/** Correos al día que puede provocar una cuenta, y que puede recibir alguien.
 *  Cancelar una invitación y crearla de nuevo también cuenta. */
const EMAILS_PER_SENDER = 30;
const EMAILS_PER_RECIPIENT = 5;

const invitationUrl = (id: string) => appUrl(`/invite/${id}`);

export async function listMembers(db: PrismaClient, viewer: Viewer) {
  const { workspaceId } = viewer;

  const [workspace, invitations] = await Promise.all([
    db.workspace.findUniqueOrThrow({
      where: { id: workspaceId },
      select: {
        ownerId: true,
        memberships: {
          orderBy: { createdAt: "asc" },
          select: {
            role: true,
            createdAt: true,
            user: {
              select: { id: true, name: true, email: true, image: true },
            },
          },
        },
      },
    }),
    db.invitation.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      select: { id: true, email: true, role: true, expiresAt: true },
    }),
  ]);

  return {
    members: workspace.memberships.map(({ role, createdAt, user }) => ({
      ...user,
      role: (user.id === workspace.ownerId ? "OWNER" : role) as WorkspaceRole,
      joinedAt: createdAt,
      isYou: user.id === viewer.userId,
    })),
    invitations: invitations.map((invitation) => ({
      ...invitation,
      isExpired: invitation.expiresAt <= new Date(),
      url: invitationUrl(invitation.id),
    })),
    seats: {
      used: workspace.memberships.length + invitations.length,
      max: MAX_SEATS,
    },
  };
}

/**
 * Invita a una persona o le reenvía su invitación.
 *
 * El enlace se devuelve siempre para poder compartirlo a mano. No es un secreto:
 * para aceptar hay que entrar con el correo invitado.
 */
export async function inviteMember(
  db: PrismaClient,
  viewer: Viewer,
  input: { email: string; role: MemberRole; inviterName: string },
) {
  const { workspaceId, userId } = viewer;
  const { email, role } = input;

  if (role === "ADMIN" && viewer.role !== "OWNER") {
    throw new DomainError(
      "FORBIDDEN",
      "Sólo la cuenta dueña puede invitar administradores",
    );
  }

  const [member, existing, members, invitations] = await Promise.all([
    db.membership.findFirst({
      where: { workspaceId, user: { email } },
      select: { id: true },
    }),
    db.invitation.findUnique({
      where: { workspaceId_email: { workspaceId, email } },
      select: { updatedAt: true },
    }),
    db.membership.count({ where: { workspaceId } }),
    db.invitation.count({ where: { workspaceId } }),
  ]);

  if (member) {
    throw new DomainError("CONFLICT", "Esa persona ya está en el espacio");
  }
  if (existing) {
    if (Date.now() - existing.updatedAt.getTime() < MINUTE) {
      throw new DomainError(
        "LIMIT_REACHED",
        "Acabas de invitar a esa persona. Espera un minuto para reenviar",
      );
    }
  } else if (members + invitations >= MAX_SEATS) {
    throw new DomainError(
      "LIMIT_REACHED",
      `Un espacio admite hasta ${MAX_SEATS} personas, contando invitaciones`,
    );
  }

  const data = {
    role,
    invitedById: userId,
    expiresAt: new Date(Date.now() + INVITATION_DAYS * DAY),
  };
  const invitation = await db.invitation.upsert({
    where: { workspaceId_email: { workspaceId, email } },
    create: { workspaceId, email, ...data },
    update: data,
    select: { id: true, email: true },
  });

  const url = invitationUrl(invitation.id);
  let emailed = false;
  if (isEmailConfigured() && (await canSendEmail(db, userId, email))) {
    try {
      await sendInvitation({
        to: email,
        url,
        workspaceName: viewer.workspaceName,
        inviterName: input.inviterName,
      });
      emailed = true;
    } catch (error) {
      // La invitación ya existe y el enlace sirve: no se pierde por el correo.
      console.error("[members] no se pudo enviar la invitación", error);
    }
  }

  return { ...invitation, url, emailed };
}

/** Sin cupo la invitación se crea igual y su enlace se comparte a mano. */
async function canSendEmail(db: PrismaClient, sender: string, email: string) {
  const rooms = await Promise.all([
    hasRoom(db, {
      key: `invite:from:${sender}`,
      limit: EMAILS_PER_SENDER,
      window: DAY,
    }),
    hasRoom(db, {
      key: `invite:to:${fingerprint(email)}`,
      limit: EMAILS_PER_RECIPIENT,
      window: DAY,
    }),
  ]);
  return rooms.every(Boolean);
}

export async function revokeInvitation(
  db: PrismaClient,
  viewer: Viewer,
  id: string,
) {
  const { count } = await db.invitation.deleteMany({
    where: { id, workspaceId: viewer.workspaceId },
  });
  if (count === 0) throw notFound("Esa invitación ya no existe");
  return { id };
}

async function requireOtherMember(
  db: PrismaClient,
  viewer: Viewer,
  userId: string,
) {
  const { workspaceId } = viewer;
  const member = await db.membership.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
    select: { role: true, workspace: { select: { ownerId: true } } },
  });
  if (!member) throw notFound("Esa persona ya no está en el espacio");
  if (member.workspace.ownerId === userId) {
    throw new DomainError("FORBIDDEN", "La cuenta dueña no se puede modificar");
  }
  return member;
}

export async function updateMemberRole(
  db: PrismaClient,
  viewer: Viewer,
  input: { userId: string; role: MemberRole },
) {
  await requireOtherMember(db, viewer, input.userId);
  const { workspaceId } = viewer;

  return db.membership.update({
    where: { workspaceId_userId: { workspaceId, userId: input.userId } },
    data: { role: input.role },
    select: { userId: true, role: true },
  });
}

/**
 * Saca a alguien del espacio. Lo que registró se queda; sus recordatorios se
 * borran, y se devuelven para quitar los eventos de su calendario: ya no debe
 * enterarse de los cobros de un espacio al que no pertenece. También caen las
 * invitaciones que mandó, o podría volver a entrar con otro correo.
 */
async function detachMember(
  db: PrismaClient,
  workspaceId: string,
  userId: string,
) {
  const mine = { userId, recurring: { workspaceId } };
  const reminders = await db.recurringReminder.findMany({
    where: mine,
    select: { id: true, userId: true },
  });

  await db.$transaction([
    db.membership.delete({
      where: { workspaceId_userId: { workspaceId, userId } },
    }),
    db.recurringReminder.deleteMany({ where: mine }),
    db.invitation.deleteMany({ where: { workspaceId, invitedById: userId } }),
    db.session.updateMany({
      where: { userId, activeWorkspaceId: workspaceId },
      data: { activeWorkspaceId: null },
    }),
  ]);

  return reminders;
}

export async function removeMember(
  db: PrismaClient,
  viewer: Viewer,
  userId: string,
) {
  const member = await requireOtherMember(db, viewer, userId);
  if (member.role === "ADMIN" && viewer.role !== "OWNER") {
    throw new DomainError(
      "FORBIDDEN",
      "Sólo la cuenta dueña puede quitar administradores",
    );
  }
  return detachMember(db, viewer.workspaceId, userId);
}

export async function leaveWorkspace(db: PrismaClient, viewer: Viewer) {
  if (viewer.role === "OWNER") {
    throw new DomainError(
      "CONFLICT",
      "Eres la cuenta dueña: puedes borrar el espacio, no salirte",
    );
  }
  return detachMember(db, viewer.workspaceId, viewer.userId);
}

const invitationSelect = {
  id: true,
  role: true,
  email: true,
  expiresAt: true,
  workspace: { select: { id: true, name: true } },
  invitedBy: { select: { name: true, email: true } },
} as const;

export async function listMyInvitations(db: PrismaClient, session: Session) {
  const rows = await db.invitation.findMany({
    where: { email: session.user.email, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
    select: invitationSelect,
  });
  return rows.map((row) => ({
    id: row.id,
    role: row.role,
    workspaceName: row.workspace.name,
    inviterName: row.invitedBy?.name ?? row.invitedBy?.email ?? null,
  }));
}

export type InvitationView =
  | { state: "missing" }
  /** Entró con otra cuenta. No se dice de qué espacio es ni para quién. */
  | { state: "wrong-account" }
  | {
      state: "ready";
      id: string;
      role: MemberRole;
      workspaceName: string;
      inviterName: string | null;
    };

export async function getInvitation(
  db: PrismaClient,
  session: Session,
  id: string,
): Promise<InvitationView> {
  const row = await db.invitation.findUnique({
    where: { id },
    select: invitationSelect,
  });

  if (!row || row.expiresAt <= new Date()) return { state: "missing" };
  if (row.email !== session.user.email) return { state: "wrong-account" };

  return {
    state: "ready",
    id: row.id,
    role: row.role,
    workspaceName: row.workspace.name,
    inviterName: row.invitedBy?.name ?? row.invitedBy?.email ?? null,
  };
}

/** Entrar con el correo invitado es lo que autoriza a aceptar: tanto Google como
 *  el enlace mágico comprueban que esa bandeja es de quien inició sesión. */
export async function acceptInvitation(
  db: PrismaClient,
  session: Session,
  id: string,
) {
  const { id: userId, email } = session.user;

  return db.$transaction(async (tx) => {
    const invitation = await tx.invitation.findFirst({
      where: { id, email, expiresAt: { gt: new Date() } },
      select: { role: true, workspace: { select: { id: true, name: true } } },
    });
    if (!invitation) throw notFound("Esta invitación venció o se canceló");

    const { workspace, role } = invitation;
    await tx.membership.upsert({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId } },
      create: { workspaceId: workspace.id, userId, role },
      update: {},
    });
    await tx.invitation.delete({ where: { id } });
    await tx.session.update({
      where: { id: session.sessionId, userId },
      data: { activeWorkspaceId: workspace.id },
    });

    return workspace;
  });
}

export async function declineInvitation(
  db: PrismaClient,
  session: Session,
  id: string,
) {
  await db.invitation.deleteMany({ where: { id, email: session.user.email } });
  return { id };
}
