import { IncomeKind, PaymentMethod, type Prisma } from "@prisma/client";
import { z } from "zod";

import { sumIncomeTotals } from "~/lib/income";
import { cleanText } from "~/lib/text";
import { DomainError, notFound, respond } from "~/server/api/contract";
import { periodInput, resolvePeriod } from "~/server/api/period";
import {
  createTRPCRouter,
  ledgerProcedure,
  writeProcedure,
} from "~/server/api/trpc";
import { deleteReceipt } from "~/server/blob";
import { assertReceipt, requireClient } from "~/server/ledger/access";

const amountInput = z.number().finite().positive().max(1_000_000_000);

/**
 * IVA e ISR se aceptan como `nullish`: `undefined` deja el valor como estaba y
 * `null` lo limpia. Sin esa distinción no habría forma de quitar un impuesto
 * capturado por error.
 */
const taxInput = z.number().finite().nonnegative().nullish();

/**
 * Un ISR mayor a lo facturado dejaría un neto negativo, que no describe ningún
 * cobro real. La regla vive aquí y no sólo en el formulario porque el chat
 * llama a estos mismos procedimientos y no debe poder saltársela.
 */
function assertRetention(
  amount: number,
  iva: number | null,
  isr: number | null,
) {
  if (isr !== null && isr > amount + (iva ?? 0)) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "La retención no puede ser mayor al total facturado",
    );
  }
}

/**
 * Procedencia del cobro. Todo es opcional: un ingreso sigue siendo válido
 * sabiendo sólo el monto y la fecha, que es como se capturaban hasta ahora.
 */
const originInput = {
  clientId: z.string().nullish(),
  kind: z.nativeEnum(IncomeKind).optional(),
  project: z.string().max(60).nullish(),
  paymentMethod: z.nativeEnum(PaymentMethod).nullish(),
};

export const incomeInclude = {
  client: true,
  createdBy: { select: { id: true, name: true } },
} satisfies Prisma.IncomeInclude;

export const useIncomes = createTRPCRouter({
  create: writeProcedure
    .input(
      z.object({
        amount: amountInput,
        iva: taxInput,
        isr: taxInput,
        description: z.string().max(200).nullish(),
        image: z.string().url().nullish(),
        date: z.date(),
        ...originInput,
      }),
    )
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Ingreso registrado", error: "No se pudo registrar el ingreso" },
        async () => {
          const { workspaceId, userId } = ctx.viewer;
          const iva = input.iva ?? null;
          const isr = input.isr ?? null;

          assertRetention(input.amount, iva, isr);
          assertReceipt(workspaceId, input.image);
          await requireClient(ctx.db, workspaceId, input.clientId);

          return ctx.db.income.create({
            data: {
              workspaceId,
              createdById: userId,
              amount: input.amount,
              iva,
              isr,
              description: cleanText(input.description),
              image: input.image ?? null,
              date: input.date,
              clientId: input.clientId ?? null,
              kind: input.kind ?? IncomeKind.OTRO,
              project: cleanText(input.project),
              paymentMethod: input.paymentMethod ?? null,
            },
            include: incomeInclude,
          });
        },
      ),
    ),

  getAll: ledgerProcedure
    .input(
      periodInput.extend({
        clientId: z.string().optional(),
        kind: z.nativeEnum(IncomeKind).optional(),
        project: z.string().optional(),
      }),
    )
    .query(({ input, ctx }) =>
      respond(
        {
          ok: "Ingresos del periodo",
          error: "No se pudieron leer los ingresos",
        },
        async () => {
          const { workspaceId } = ctx.viewer;
          const { from, to } = await resolvePeriod(ctx.db, ctx.viewer, input);

          return ctx.db.income.findMany({
            where: {
              workspaceId,
              date: { gte: from, lt: to },
              clientId: input.clientId,
              kind: input.kind,
              project: input.project,
            },
            include: incomeInclude,
            orderBy: [{ date: "desc" }, { createdAt: "desc" }],
          });
        },
      ),
    ),

  getOne: ledgerProcedure
    .input(z.object({ id: z.string() }))
    .query(({ input, ctx }) =>
      respond(
        { ok: "Ingreso", error: "No se pudo leer el ingreso" },
        async () => {
          const income = await ctx.db.income.findFirst({
            where: { id: input.id, workspaceId: ctx.viewer.workspaceId },
            include: incomeInclude,
          });
          if (!income) throw notFound("Ese ingreso ya no existe");
          return income;
        },
      ),
    ),

  /** Los proyectos más recientes, para volver a escribirlos igual. */
  getProjects: ledgerProcedure.query(({ ctx }) =>
    respond(
      { ok: "Proyectos", error: "No se pudieron leer los proyectos" },
      async () => {
        const groups = await ctx.db.income.groupBy({
          by: ["project", "clientId"],
          where: {
            workspaceId: ctx.viewer.workspaceId,
            project: { not: null },
          },
          _max: { date: true },
          orderBy: { _max: { date: "desc" } },
          take: 50,
        });
        return groups.flatMap(({ project, clientId }) =>
          project ? { name: project, clientId } : [],
        );
      },
    ),
  ),

  update: writeProcedure
    .input(
      z.object({
        id: z.string(),
        amount: amountInput.optional(),
        iva: taxInput,
        isr: taxInput,
        description: z.string().max(200).nullish(),
        image: z.string().url().nullish(),
        date: z.date().optional(),
        ...originInput,
      }),
    )
    .mutation(({ input, ctx }) =>
      respond(
        {
          ok: "Ingreso actualizado",
          error: "No se pudo actualizar el ingreso",
        },
        async () => {
          const { workspaceId } = ctx.viewer;
          const { id, description, project, ...rest } = input;

          const current = await ctx.db.income.findFirst({
            where: { id, workspaceId },
            select: { amount: true, iva: true, isr: true, image: true },
          });
          if (!current) throw notFound("Ese ingreso ya no existe");

          // La edición es parcial, así que la regla se valida sobre el
          // resultado final: lo que llega mezclado con lo que ya estaba.
          assertRetention(
            input.amount ?? current.amount,
            input.iva === undefined ? current.iva : input.iva,
            input.isr === undefined ? current.isr : input.isr,
          );
          assertReceipt(workspaceId, input.image, current.image);
          await requireClient(ctx.db, workspaceId, input.clientId);

          const income = await ctx.db.income.update({
            where: { id, workspaceId },
            data: {
              ...rest,
              // `null` limpia el campo, `undefined` lo conserva.
              ...(description === undefined
                ? {}
                : { description: cleanText(description) }),
              ...(project === undefined ? {} : { project: cleanText(project) }),
            },
            include: incomeInclude,
          });

          // Si la factura cambió hay que soltar la anterior, si no queda
          // huérfana en el store para siempre.
          if (current.image !== income.image) {
            await deleteReceipt(current.image);
          }

          return income;
        },
      ),
    ),

  delete: writeProcedure
    .input(z.object({ id: z.string() }))
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Ingreso eliminado", error: "No se pudo eliminar el ingreso" },
        async () => {
          const income = await ctx.db.income.delete({
            where: { id: input.id, workspaceId: ctx.viewer.workspaceId },
            include: incomeInclude,
          });
          await deleteReceipt(income.image);
          return income;
        },
      ),
    ),

  /**
   * Totales del periodo ya desglosados, que es lo que se necesita a la hora de
   * declarar: cuánto se cobró, cuánto de eso es IVA trasladado, cuánto ISR
   * retuvieron y cuánto quedó neto.
   */
  getPeriodStats: ledgerProcedure.input(periodInput).query(({ input, ctx }) =>
    respond(
      { ok: "Totales del periodo", error: "No se pudo calcular el periodo" },
      async () => {
        const { workspaceId } = ctx.viewer;
        const { from, to } = await resolvePeriod(ctx.db, ctx.viewer, input);

        const incomes = await ctx.db.income.findMany({
          where: { workspaceId, date: { gte: from, lt: to } },
          select: { amount: true, iva: true, isr: true },
        });

        return { ...sumIncomeTotals(incomes), incomeCount: incomes.length };
      },
    ),
  ),
});
