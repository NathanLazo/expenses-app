import { z } from "zod";

import { roundToCents } from "~/lib/income";
import { cleanText } from "~/lib/text";
import { DomainError, respond } from "~/server/api/contract";
import { periodInput, resolvePeriod } from "~/server/api/period";
import {
  createTRPCRouter,
  ledgerProcedure,
  writeProcedure,
} from "~/server/api/trpc";
import { deleteReceipts } from "~/server/blob";
import { requireCategory } from "~/server/ledger/access";

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const icon = z.string().min(1).max(16);
const budget = z.number().finite().positive().max(1_000_000_000);

export const useCategories = createTRPCRouter({
  /**
   * `spent` y `spentCount` son del periodo pedido (por defecto el ciclo
   * vigente), que es contra lo que se compara el presupuesto; `_count` es de
   * toda la historia, para avisar cuántos gastos se irían al borrarla.
   */
  getAll: ledgerProcedure
    .input(periodInput.optional())
    .query(({ input, ctx }) =>
      respond(
        {
          ok: "Categorías del espacio",
          error: "No se pudieron leer las categorías",
        },
        async () => {
          const { workspaceId } = ctx.viewer;
          const { from, to } = await resolvePeriod(
            ctx.db,
            ctx.viewer,
            input ?? {},
          );

          const [categories, groups] = await Promise.all([
            ctx.db.category.findMany({
              where: { workspaceId },
              include: {
                _count: { select: { expenses: true, recurringExpenses: true } },
              },
              orderBy: { createdAt: "desc" },
            }),
            ctx.db.expense.groupBy({
              by: ["categoryId"],
              where: { workspaceId, date: { gte: from, lt: to } },
              _sum: { amount: true },
              _count: { _all: true },
            }),
          ]);

          const byCategory = new Map(
            groups.map((group) => [group.categoryId, group]),
          );

          return categories.map((category) => {
            const group = byCategory.get(category.id);
            return {
              ...category,
              spent: roundToCents(group?._sum.amount ?? 0),
              spentCount: group?._count._all ?? 0,
            };
          });
        },
      ),
    ),

  create: writeProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(40),
        description: z.string().max(200).nullish(),
        color: color.default("#3B82F6"),
        icon: icon.default("💰"),
        budget: budget.nullish(),
      }),
    )
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Categoría creada", error: "No se pudo crear la categoría" },
        () =>
          ctx.db.category.create({
            data: {
              ...input,
              description: cleanText(input.description),
              workspaceId: ctx.viewer.workspaceId,
            },
          }),
      ),
    ),

  update: writeProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().trim().min(1).max(40).optional(),
        description: z.string().max(200).nullish(),
        color: color.optional(),
        icon: icon.optional(),
        // `null` quita el presupuesto; `undefined` lo deja como estaba.
        budget: budget.nullish(),
      }),
    )
    .mutation(({ input, ctx }) =>
      respond(
        {
          ok: "Categoría actualizada",
          error: "No se pudo actualizar la categoría",
        },
        () => {
          const { id, description, ...data } = input;
          return ctx.db.category.update({
            where: { id, workspaceId: ctx.viewer.workspaceId },
            data: {
              ...data,
              ...(description === undefined
                ? {}
                : { description: cleanText(description) }),
            },
          });
        },
      ),
    ),

  delete: writeProcedure
    .input(
      z.object({
        id: z.string(),
        /** Categoría que se queda con sus gastos y suscripciones. Sin ella, los
         *  gastos se borran también. */
        moveTo: z.string().optional(),
      }),
    )
    .mutation(({ input, ctx }) =>
      respond(
        {
          ok: "Categoría eliminada",
          error: "No se pudo eliminar la categoría",
        },
        async () => {
          const { workspaceId } = ctx.viewer;
          const scope = { categoryId: input.id, workspaceId };

          if (input.moveTo !== undefined) {
            if (input.moveTo === input.id) {
              throw new DomainError(
                "VALIDATION_ERROR",
                "Elige una categoría distinta a la que vas a eliminar",
              );
            }
            await requireCategory(ctx.db, workspaceId, input.moveTo);

            const data = { categoryId: input.moveTo };
            const [, , moved] = await ctx.db.$transaction([
              ctx.db.expense.updateMany({ where: scope, data }),
              ctx.db.recurringExpense.updateMany({ where: scope, data }),
              ctx.db.category.delete({ where: { id: input.id, workspaceId } }),
            ]);
            return moved;
          }

          const recurring = await ctx.db.recurringExpense.count({
            where: scope,
          });
          if (recurring > 0) {
            throw new DomainError(
              "CONFLICT",
              recurring === 1
                ? "Tiene una suscripción. Cámbiala de categoría antes de eliminarla"
                : `Tiene ${recurring} suscripciones. Cámbialas de categoría antes de eliminarla`,
            );
          }

          // Los gastos se van en cascada con la categoría; sus fotos no, así
          // que se anotan antes para borrarlas después.
          const receipts = await ctx.db.expense.findMany({
            where: { ...scope, image: { not: null } },
            select: { image: true },
          });

          const category = await ctx.db.category.delete({
            where: { id: input.id, workspaceId },
          });
          await deleteReceipts(receipts.map((expense) => expense.image));

          return category;
        },
      ),
    ),
});
