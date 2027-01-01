import { randomUUID } from "node:crypto";

import type { MemberRole, Prisma, PrismaClient } from "@prisma/client";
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

/** Un administrador suma miembros, no otros administradores. */
const canInvite = (viewer: Viewer, role: MemberRole) =>
  viewer.role === "OWNER" || (viewer.role === "ADMIN" && role === "MEMBER");

/** Aparta el espacio: lo que decide quién entra va uno tras otro, y los roles se
 *  leen después de esperar. */
const lockWorkspace = (db: Prisma.TransactionClient, id: string) =>
  db.workspace.update({
    where: { id },
    data: { updatedAt: new Date() },
    select: { id: true },
  });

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
              select: { id: true, name: true, email: true },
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
    invitations: invitations.map(({ id, ...invitation }) => ({
      ...invitation,
      isExpired: invitation.expiresAt <= new Date(),
      // Quien tiene el enlace puede registrar ese correo y entrar: sólo lo ve
      // quien podría invitar con ese mismo rol.
      url: canInvite(viewer, invitation.role) ? invitationUrl(id) : null,
    })),
    seats: {
      used: workspace.memberships.length + invitations.length,
      max: MAX_SEATS,
    },
  };
}

/**
 * Invita a una persona o le reenvía su invitación. El enlace se devuelve siempre
 * para poder compartirlo a mano.
 */
export async function inviteMember(
  db: PrismaClient,
  viewer: Viewer,
  input: { email: string; role: MemberRole; inviter: Session["user"] },
) {
  const { workspaceId, userId } = viewer;
  const { email, role } = input;

  if (!canInvite(viewer, role)) {
    throw new DomainError(
      "FORBIDDEN",
      "Sólo la cuenta dueña puede invitar administradores",
    );
  }

  const invitation = await db.$transaction(async (tx) => {
    await lockWorkspace(tx, workspaceId);

    const sender = await tx.membership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
      select: { role: true },
    });
    if (sender?.role !== "ADMIN") {
      throw new DomainError("FORBIDDEN", "Ya no administras este espacio");
    }

    const member = await tx.membership.findFirst({
      where: { workspaceId, user: { email } },
      select: { id: true },
    });
    if (member) {
      throw new DomainError("CONFLICT", "Esa persona ya está en el espacio");
    }

    const existing = await tx.invitation.findUnique({
      where: { workspaceId_email: { workspaceId, email } },
      select: { role: true, updatedAt: true },
    });
    if (existing) {
      if (!canInvite(viewer, existing.role)) {
        throw new DomainError(
          "FORBIDDEN",
          "Sólo la cuenta dueña puede cambiar esa invitación",
        );
      }
      if (Date.now() - existing.updatedAt.getTime() < MINUTE) {
        throw new DomainError(
          "LIMIT_REACHED",
          "Acabas de invitar a esa persona. Espera un minuto para reenviar",
        );
      }
    } else {
      const members = await tx.membership.count({ where: { workspaceId } });
      const invitations = await tx.invitation.count({
        where: { workspaceId },
      });
      if (members + invitations >= MAX_SEATS) {
        throw new DomainError(
          "LIMIT_REACHED",
          `Un espacio admite hasta ${MAX_SEATS} personas, contando invitaciones`,
        );
      }
    }

    const data = {
      role,
      invitedById: userId,
      expiresAt: new Date(Date.now() + INVITATION_DAYS * DAY),
    };
    return tx.invitation.upsert({
      where: { workspaceId_email: { workspaceId, email } },
      create: { workspaceId, email, ...data },
      // Con otro rol estrena enlace: quien vio el anterior no debe heredarlo.
      update: existing?.role === role ? data : { ...data, id: randomUUID() },
      select: { id: true },
    });
  });

  const url = invitationUrl(invitation.id);
  let emailed = false;
  if (isEmailConfigured() && (await canSendEmail(db, userId, email))) {
    try {
      await sendInvitation({
        to: email,
        url,
        workspaceName: viewer.workspaceName,
        inviter: input.inviter,
      });
      emailed = true;
    } catch (error) {
      // La invitación ya existe y el enlace sirve: no se pierde por el correo.
      console.error("[members] no se pudo enviar la invitación", error);
    }
  }

  return { email, url, emailed };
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

/** Por correo y no por id, que es el secreto del enlace. */
export async function revokeInvitation(
  db: PrismaClient,
  viewer: Viewer,
  email: string,
) {
  const { count } = await db.invitation.deleteMany({
    where: {
      email,
      workspaceId: viewer.workspaceId,
      ...(viewer.role === "OWNER" ? {} : { role: "MEMBER" }),
    },
  });
  if (count === 0) throw notFound("Esa invitación ya no existe");
  return { email };
}

async function requireOtherMember(
  db: Prisma.TransactionClient,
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

/** Para cuando alguien deja de administrar: vio los enlaces, y con uno podría
 *  volver registrando el correo invitado. */
const cancelInvitations = (db: Prisma.TransactionClient, workspaceId: string) =>
  db.invitation.deleteMany({ where: { workspaceId } });

export async function updateMemberRole(
  db: PrismaClient,
  viewer: Viewer,
  input: { userId: string; role: MemberRole },
) {
  const { workspaceId } = viewer;
  const { userId, role } = input;

  return db.$transaction(async (tx) => {
    await lockWorkspace(tx, workspaceId);
    const before = await requireOtherMember(tx, viewer, userId);
    if (before.role === "ADMIN" && role !== "ADMIN") {
      await cancelInvitations(tx, workspaceId);
    }
    return tx.membership.update({
      where: { workspaceId_userId: { workspaceId, userId } },
      data: { role },
      select: { userId: true, role: true },
    });
  });
}

/**
 * Saca a alguien del espacio. Lo que registró se queda; sus recordatorios se
 * borran, y se devuelven para quitar los eventos de su calendario: ya no debe
 * enterarse de los cobros de un espacio al que no pertenece.
 */
async function detachMember(
  db: Prisma.TransactionClient,
  workspaceId: string,
  userId: string,
) {
  const mine = { userId, recurring: { workspaceId } };
  const reminders = await db.recurringReminder.findMany({
    where: mine,
    select: { id: true, userId: true },
  });

  const { role } = await db.membership.delete({
    where: { workspaceId_userId: { workspaceId, userId } },
    select: { role: true },
  });
  await db.recurringReminder.deleteMany({ where: mine });
  await db.session.updateMany({
    where: { userId, activeWorkspaceId: workspaceId },
    data: { activeWorkspaceId: null },
  });
  if (role === "ADMIN") await cancelInvitations(db, workspaceId);

  return reminders;
}

export async function removeMember(
  db: PrismaClient,
  viewer: Viewer,
  userId: string,
) {
  const { workspaceId } = viewer;

  return db.$transaction(async (tx) => {
    await lockWorkspace(tx, workspaceId);
    const member = await requireOtherMember(tx, viewer, userId);
    if (member.role === "ADMIN" && viewer.role !== "OWNER") {
      throw new DomainError(
        "FORBIDDEN",
        "Sólo la cuenta dueña puede quitar administradores",
      );
    }
    return detachMember(tx, workspaceId, userId);
  });
}

export async function leaveWorkspace(db: PrismaClient, viewer: Viewer) {
  if (viewer.role === "OWNER") {
    throw new DomainError(
      "CONFLICT",
      "Eres la cuenta dueña: puedes borrar el espacio, no salirte",
    );
  }
  const { workspaceId, userId } = viewer;

  return db.$transaction(async (tx) => {
    await lockWorkspace(tx, workspaceId);
    return detachMember(tx, workspaceId, userId);
  });
}

/** Para avisarle a quien entró sin abrir su enlace. No dice de qué espacio es:
 *  nadie ha comprobado que ese correo sea suyo. */
export async function hasInvitation(db: PrismaClient, session: Session) {
  const count = await db.invitation.count({
    where: { email: session.user.email, expiresAt: { gt: new Date() } },
  });
  return count > 0;
}

type InvitedTo = { workspaceName: string; inviterName: string | null };

export type InvitationView =
  | { state: "missing" }
  /** Entró con otra cuenta, la de `signedInAs`. No se dice de qué espacio es ni
   *  para quién. */
  | { state: "wrong-account"; signedInAs: string }
  | ({
      state: "signed-out";
      emailHint: string;
      /** Si ya puede entrar o primero tiene que registrarse. */
      hasAccount: boolean;
    } & InvitedTo)
  | ({ state: "ready"; id: string; role: MemberRole } & InvitedTo);

/** Le basta a quien fue invitado para reconocer cuál de sus correos es. Entero,
 *  cualquiera que encontrara el enlace sabría con cuál registrarse. */
function hintFor(email: string) {
  const [user = "", domain = ""] = email.split("@");
  const ending = domain.slice(domain.lastIndexOf("."));
  return `${user.charAt(0)}•••@${domain.charAt(0)}•••${ending}`;
}

/** Lo que ve quien abre el enlace, con sesión o sin ella. */
export async function getInvitation(
  db: PrismaClient,
  session: Session | null,
  id: string,
): Promise<InvitationView> {
  const row = await db.invitation.findUnique({
    where: { id },
    select: {
      email: true,
      role: true,
      expiresAt: true,
      workspace: { select: { name: true } },
      invitedBy: { select: { name: true, email: true } },
    },
  });
  if (!row || row.expiresAt <= new Date()) return { state: "missing" };

  const { email, role } = row;
  const invitedTo: InvitedTo = {
    workspaceName: row.workspace.name,
    inviterName: row.invitedBy?.name ?? row.invitedBy?.email ?? null,
  };

  if (!session) {
    const accounts = await db.user.count({ where: { email } });
    return {
      state: "signed-out",
      emailHint: hintFor(email),
      hasAccount: accounts > 0,
      ...invitedTo,
    };
  }
  return session.user.email === email
    ? { state: "ready", id, role, ...invitedTo }
    : { state: "wrong-account", signedInAs: session.user.email };
}

/** Hacen falta el enlace y el correo: el enlace prueba que la invitación llegó a
 *  quien la usa, y el correo, que es la persona que se quiso invitar. */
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
    await lockWorkspace(tx, workspace.id);
    await tx.membership.upsert({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId } },
      create: { workspaceId: workspace.id, userId, role },
      update: {},
    });
    // Si la cancelaron mientras esperaba, falla y nadie entra.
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
