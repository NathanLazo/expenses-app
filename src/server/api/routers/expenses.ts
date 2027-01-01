import type { Prisma } from "@prisma/client";
import { z } from "zod";

import { accentVariants, words } from "~/lib/search-match";
import { cleanText } from "~/lib/text";
import { notFound, respond } from "~/server/api/contract";
import { periodInput, resolvePeriod } from "~/server/api/period";
import {
  createTRPCRouter,
  ledgerProcedure,
  writeProcedure,
} from "~/server/api/trpc";
import { deleteReceipt, isWorkspaceReceipt } from "~/server/blob";
import { assertReceipt, requireCategory } from "~/server/ledger/access";

/** Lo que cualquier lista de gastos necesita para pintar una fila. */
export const expenseInclude = {
  category: true,
  createdBy: { select: { id: true, name: true } },
} satisfies Prisma.ExpenseInclude;

const SEARCH_RESULTS = 6;
const MAX_SEARCH_WORDS = 5;

const amountInput = z.number().finite().positive().max(1_000_000_000);

export const useExpenses = createTRPCRouter({
  create: writeProcedure
    .input(
      z.object({
        amount: amountInput,
        // IVA acreditable incluido en `amount`. Null cuando no se capturó, que
        // no es lo mismo que cero: sin capturar no sabemos si el gasto llevaba.
        iva: z.number().finite().nonnegative().nullish(),
        description: z.string().max(200).nullish(),
        date: z.date(),
        categoryId: z.string(),
        image: z.string().url().nullish(),
      }),
    )
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Gasto registrado", error: "No se pudo registrar el gasto" },
        async () => {
          const { workspaceId, userId } = ctx.viewer;
          await requireCategory(ctx.db, workspaceId, input.categoryId);
          assertReceipt(workspaceId, input.image);

          return ctx.db.expense.create({
            data: {
              workspaceId,
              createdById: userId,
              amount: input.amount,
              iva: input.iva ?? null,
              description: cleanText(input.description),
              date: input.date,
              categoryId: input.categoryId,
              image: input.image ?? null,
            },
          });
        },
      ),
    ),

  getAll: ledgerProcedure
    .input(periodInput.extend({ categoryId: z.string().optional() }))
    .query(({ input, ctx }) =>
      respond(
        { ok: "Gastos del periodo", error: "No se pudieron leer los gastos" },
        async () => {
          const { workspaceId } = ctx.viewer;
          const { from, to } = await resolvePeriod(ctx.db, ctx.viewer, input);

          return ctx.db.expense.findMany({
            where: {
              workspaceId,
              categoryId: input.categoryId,
              date: { gte: from, lt: to },
            },
            include: expenseInclude,
            orderBy: [{ date: "desc" }, { createdAt: "desc" }],
          });
        },
      ),
    ),

  getOne: ledgerProcedure
    .input(z.object({ id: z.string() }))
    .query(({ input, ctx }) =>
      respond({ ok: "Gasto", error: "No se pudo leer el gasto" }, async () => {
        const expense = await ctx.db.expense.findFirst({
          where: { id: input.id, workspaceId: ctx.viewer.workspaceId },
          include: expenseInclude,
        });
        if (!expense) throw notFound("Ese gasto ya no existe");
        return expense;
      }),
    ),

  /** Para la paleta ⌘K. Busca en todo el historial, no sólo en el periodo. */
  search: ledgerProcedure
    .input(z.object({ query: z.string().trim().min(2).max(80) }))
    .query(({ input, ctx }) =>
      respond({ ok: "Resultados", error: "No se pudo buscar" }, async () => {
        const amount = Number(input.query.replace(/[$,\s]/g, ""));

        // Todas las palabras, en cualquier orden y con o sin acentos.
        const byWords = words(input.query)
          .slice(0, MAX_SEARCH_WORDS)
          .map((word) => ({
            OR: accentVariants(word).flatMap((variant) => {
              const contains = {
                contains: variant,
                mode: "insensitive",
              } as const;
              return [
                { description: contains },
                { category: { name: contains } },
              ];
            }),
          }));

        return ctx.db.expense.findMany({
          where: {
            workspaceId: ctx.viewer.workspaceId,
            OR: [{ AND: byWords }, ...(amount > 0 ? [{ amount }] : [])],
          },
          include: expenseInclude,
          orderBy: [{ date: "desc" }, { createdAt: "desc" }],
          take: SEARCH_RESULTS,
        });
      }),
    ),

  update: writeProcedure
    .input(
      z.object({
        id: z.string(),
        amount: amountInput.optional(),
        iva: z.number().finite().nonnegative().nullish(),
        description: z.string().max(200).nullish(),
        categoryId: z.string().optional(),
        date: z.date().optional(),
        image: z.string().url().nullish(),
      }),
    )
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Gasto actualizado", error: "No se pudo actualizar el gasto" },
        async () => {
          const { workspaceId } = ctx.viewer;
          const { id, description, ...rest } = input;

          const previous = await ctx.db.expense.findFirst({
            where: { id, workspaceId },
            select: { image: true },
          });
          if (!previous) throw notFound("Ese gasto ya no existe");

          if (input.categoryId) {
            await requireCategory(ctx.db, workspaceId, input.categoryId);
          }
          assertReceipt(workspaceId, input.image, previous.image);

          const expense = await ctx.db.expense.update({
            where: { id, workspaceId },
            data: {
              ...rest,
              // Sin descripción el campo se limpia; si no viene en el input, se
              // deja como estaba.
              ...(description === undefined
                ? {}
                : { description: cleanText(description) }),
            },
            include: expenseInclude,
          });

          // Si el ticket cambió hay que soltar el anterior, si no queda
          // huérfano en el store para siempre.
          if (previous.image !== expense.image) {
            await deleteReceipt(previous.image);
          }

          return expense;
        },
      ),
    ),

  delete: writeProcedure
    .input(z.object({ id: z.string() }))
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Gasto eliminado", error: "No se pudo eliminar el gasto" },
        async () => {
          const expense = await ctx.db.expense.delete({
            where: { id: input.id, workspaceId: ctx.viewer.workspaceId },
            include: expenseInclude,
          });
          await deleteReceipt(expense.image);
          return expense;
        },
      ),
    ),

  /**
   * Borra una imagen que se subió pero nunca llegó a guardarse (el usuario la
   * quitó, la reemplazó o cerró el formulario). Sin esto, cada foto descartada
   * quedaría ocupando espacio en Blob para siempre.
   *
   * Vive en este router por historia, pero sirve a los dos formularios que
   * suben imágenes: tickets de gasto y facturas de ingreso.
   */
  discardReceipt: writeProcedure
    .input(z.object({ url: z.string().url() }))
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Imagen descartada", error: "No se pudo descartar la imagen" },
        async () => {
          const { workspaceId } = ctx.viewer;
          if (!isWorkspaceReceipt(workspaceId, input.url)) {
            return { deleted: false };
          }

          // Red de seguridad: si algún gasto o ingreso todavía apunta a esa
          // URL, no se toca. Omitir los ingresos aquí borraría la factura de
          // uno ya guardado en cuanto el usuario descartara otra imagen.
          const where = { workspaceId, image: input.url };
          const [expense, income] = await Promise.all([
            ctx.db.expense.findFirst({ where, select: { id: true } }),
            ctx.db.income.findFirst({ where, select: { id: true } }),
          ]);
          if (expense ?? income) return { deleted: false };

          await deleteReceipt(input.url);
          return { deleted: true };
        },
      ),
    ),

  getPeriodStats: ledgerProcedure.input(periodInput).query(({ input, ctx }) =>
    respond(
      { ok: "Totales del periodo", error: "No se pudo calcular el periodo" },
      async () => {
        const { workspaceId } = ctx.viewer;
        const { from, to } = await resolvePeriod(ctx.db, ctx.viewer, input);

        const [groups, categories] = await Promise.all([
          ctx.db.expense.groupBy({
            by: ["categoryId"],
            where: { workspaceId, date: { gte: from, lt: to } },
            _sum: { amount: true },
            _count: { _all: true },
          }),
          ctx.db.category.findMany({ where: { workspaceId } }),
        ]);

        const byId = new Map(categories.map((item) => [item.id, item]));
        const categoryStats = groups.flatMap((group) => {
          const category = byId.get(group.categoryId);
          return category
            ? [
                {
                  category,
                  total: group._sum.amount ?? 0,
                  count: group._count._all,
                },
              ]
            : [];
        });

        return {
          from,
          to,
          totalSpent: categoryStats.reduce((sum, item) => sum + item.total, 0),
          expenseCount: categoryStats.reduce(
            (sum, item) => sum + item.count,
            0,
          ),
          categoryStats,
        };
      },
    ),
  ),
});
