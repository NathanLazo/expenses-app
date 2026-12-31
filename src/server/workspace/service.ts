import type { Prisma, PrismaClient } from "@prisma/client";
import type { Session } from "next-auth";

import { MAX_OWNED_WORKSPACES, TRIAL_DAYS } from "~/lib/plan";
import { DomainError, notFound } from "~/server/api/contract";
import { isPlatformOwner } from "~/server/billing/config";
import { hasLiveSubscription } from "~/server/billing/service";
import type { Viewer, WorkspaceRole } from "./viewer";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Para que el primer gasto se pueda registrar sin configurar nada antes. */
const STARTER_CATEGORIES = [
  { name: "Comida", icon: "🍔", color: "#F59E0B" },
  { name: "Súper", icon: "🛒", color: "#10B981" },
  { name: "Casa", icon: "🏠", color: "#3B82F6" },
  { name: "Transporte", icon: "🚗", color: "#06B6D4" },
  { name: "Suscripciones", icon: "🔁", color: "#8B5CF6" },
  { name: "Salud", icon: "💊", color: "#EF4444" },
  { name: "Entretenimiento", icon: "🎬", color: "#EC4899" },
];

export async function listWorkspaces(db: PrismaClient, userId: string) {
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
          _count: { select: { memberships: true } },
        },
      },
    },
  });

  return memberships.map(({ role, workspace }) => ({
    id: workspace.id,
    name: workspace.name,
    role: (workspace.ownerId === userId ? "OWNER" : role) as WorkspaceRole,
    memberCount: workspace._count.memberships,
  }));
}

/**
 * Datos anteriores a los espacios de trabajo. Sólo los ve y los adopta la cuenta
 * que opera la plataforma, y sólo si todavía no tiene un espacio propio.
 */
export async function findLegacyData(db: PrismaClient, session: Session) {
  if (!isPlatformOwner(session.user.email)) return null;

  const owned = await db.workspace.count({
    where: { ownerId: session.user.id },
  });
  if (owned > 0) return null;

  const where = { workspaceId: null };
  const [expenses, incomes, categories, clients] = await Promise.all([
    db.expense.count({ where }),
    db.income.count({ where }),
    db.category.count({ where }),
    db.client.count({ where }),
  ]);

  return expenses + incomes + categories + clients > 0
    ? { expenses, incomes, categories, clients }
    : null;
}

async function adoptLegacyData(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  timeZone: string,
) {
  const where = { workspaceId: null };
  const data = { workspaceId };

  await tx.client.updateMany({ where, data });
  const { count: categories } = await tx.category.updateMany({ where, data });
  await tx.expense.updateMany({ where, data });
  await tx.income.updateMany({ where, data });
  // Antes había una sola fila de configuración, con id "global".
  const { count: settings } = await tx.appSettings.updateMany({
    where: { id: "global", workspaceId: null },
    data: { workspaceId, timeZone },
  });

  return { hasCategories: categories > 0, hasSettings: settings > 0 };
}

export async function createWorkspace(
  db: PrismaClient,
  session: Session,
  input: { name: string; currency: string; timeZone: string },
) {
  const userId = session.user.id;
  const legacy = await findLegacyData(db, session);

  return db.$transaction(
    async (tx) => {
      // Aparta la fila de la cuenta: dos altas a la vez se cuentan una tras otra.
      await tx.user.update({
        where: { id: userId },
        data: { updatedAt: new Date() },
        select: { id: true },
      });
      const owned = await tx.workspace.count({ where: { ownerId: userId } });
      if (owned >= MAX_OWNED_WORKSPACES) {
        throw new DomainError(
          "LIMIT_REACHED",
          `Puedes tener hasta ${MAX_OWNED_WORKSPACES} espacios`,
        );
      }

      const workspace = await tx.workspace.create({
        data: {
          name: input.name,
          ownerId: userId,
          memberships: { create: { userId, role: "ADMIN" } },
        },
        select: { id: true, name: true },
      });

      // La prueba empieza con el primer espacio y no se reinicia con el segundo.
      await tx.user.updateMany({
        where: { id: userId, trialEndsAt: null },
        data: { trialEndsAt: new Date(Date.now() + TRIAL_DAYS * DAY_MS) },
      });

      const adopted = legacy
        ? await adoptLegacyData(tx, workspace.id, input.timeZone)
        : { hasCategories: false, hasSettings: false };

      if (!adopted.hasSettings) {
        await tx.appSettings.create({
          data: {
            workspaceId: workspace.id,
            currency: input.currency,
            timeZone: input.timeZone,
          },
        });
      }
      if (!adopted.hasCategories) {
        await tx.category.createMany({
          data: STARTER_CATEGORIES.map((category) => ({
            ...category,
            workspaceId: workspace.id,
          })),
        });
      }

      await tx.session.update({
        where: { id: session.sessionId, userId },
        data: { activeWorkspaceId: workspace.id },
      });

      return workspace;
    },
    // Adoptar años de movimientos puede pasar de los 5 s que da Prisma.
    { timeout: 30_000 },
  );
}

/** Cambia el espacio abierto en este dispositivo. */
export async function switchWorkspace(
  db: PrismaClient,
  session: Session,
  workspaceId: string,
) {
  const userId = session.user.id;
  const membership = await db.membership.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
    select: { workspace: { select: { id: true, name: true } } },
  });
  if (!membership) throw notFound("Ya no tienes acceso a ese espacio");

  await db.session.update({
    where: { id: session.sessionId, userId },
    data: { activeWorkspaceId: workspaceId },
  });
  return membership.workspace;
}

export const renameWorkspace = (
  db: PrismaClient,
  viewer: Viewer,
  name: string,
) =>
  db.workspace.update({
    where: { id: viewer.workspaceId },
    data: { name },
    select: { id: true, name: true },
  });

/**
 * Borra el espacio con todo lo que tiene. Devuelve lo que vive fuera de la base
 * (fotos y eventos de calendario) para que se limpie después.
 */
export async function deleteWorkspace(
  db: PrismaClient,
  viewer: Viewer,
  confirmation: string,
) {
  const { workspaceId } = viewer;

  if (confirmation.trim() !== viewer.workspaceName) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "El nombre no coincide con el del espacio",
    );
  }
  if (await hasLiveSubscription(db, workspaceId)) {
    throw new DomainError(
      "CONFLICT",
      "Cancela primero el plan: si se borra el espacio, Stripe lo seguiría cobrando",
    );
  }

  const withImage = {
    where: { workspaceId, image: { not: null } },
    select: { image: true },
  } as const;
  const [expenses, incomes, reminders] = await Promise.all([
    db.expense.findMany(withImage),
    db.income.findMany(withImage),
    db.recurringReminder.findMany({
      where: { recurring: { workspaceId } },
      select: { id: true, userId: true },
    }),
  ]);

  await db.workspace.delete({ where: { id: workspaceId } });

  return {
    images: [...expenses, ...incomes].map((row) => row.image),
    reminders,
  };
}
