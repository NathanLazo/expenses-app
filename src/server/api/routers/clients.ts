import { z } from "zod";

import { sumIncomeTotals } from "~/lib/income";
import { cleanText } from "~/lib/text";
import { respond } from "~/server/api/contract";
import { periodInput, resolvePeriod } from "~/server/api/period";
import {
  createTRPCRouter,
  ledgerProcedure,
  writeProcedure,
} from "~/server/api/trpc";

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const icon = z.string().min(1).max(16);

export const useClients = createTRPCRouter({
  getAll: ledgerProcedure
    .input(periodInput.optional())
    .query(({ input, ctx }) =>
      respond(
        {
          ok: "Clientes del espacio",
          error: "No se pudieron leer los clientes",
        },
        async () => {
          const { workspaceId } = ctx.viewer;
          const { from, to } = await resolvePeriod(
            ctx.db,
            ctx.viewer,
            input ?? {},
          );

          const clients = await ctx.db.client.findMany({
            where: { workspaceId },
            include: {
              // Sólo los importes del periodo, que es contra lo que se compara.
              // `select` estrecho: la lista no necesita el concepto ni la imagen.
              incomes: {
                where: { date: { gte: from, lt: to } },
                select: { amount: true, iva: true, isr: true },
              },
              _count: { select: { incomes: true } },
            },
            orderBy: { name: "asc" },
          });

          // El neto del periodo se resuelve aquí y no en cada pantalla, para que
          // nadie vuelva a reimplementar `base + IVA - ISR`.
          return clients.map(({ incomes, ...client }) => ({
            ...client,
            periodTotals: sumIncomeTotals(incomes),
            periodCount: incomes.length,
          }));
        },
      ),
    ),

  create: writeProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(60),
        color: color.default("#3B82F6"),
        icon: icon.default("💼"),
        notes: z.string().max(200).nullish(),
      }),
    )
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Cliente creado", error: "No se pudo crear el cliente" },
        () =>
          ctx.db.client.create({
            data: {
              ...input,
              notes: cleanText(input.notes),
              workspaceId: ctx.viewer.workspaceId,
            },
          }),
      ),
    ),

  update: writeProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().trim().min(1).max(60).optional(),
        color: color.optional(),
        icon: icon.optional(),
        notes: z.string().max(200).nullish(),
      }),
    )
    .mutation(({ input, ctx }) =>
      respond(
        {
          ok: "Cliente actualizado",
          error: "No se pudo actualizar el cliente",
        },
        () => {
          const { id, notes, ...data } = input;
          return ctx.db.client.update({
            where: { id, workspaceId: ctx.viewer.workspaceId },
            data: {
              ...data,
              ...(notes === undefined ? {} : { notes: cleanText(notes) }),
            },
          });
        },
      ),
    ),

  /**
   * A diferencia de borrar una categoría, esto NO arrastra los movimientos:
   * la relación es `SetNull`, así que los ingresos se conservan y quedan sin
   * cliente. Se devuelve cuántos quedaron sueltos para poder decirlo en la UI.
   */
  delete: writeProcedure
    .input(z.object({ id: z.string() }))
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Cliente eliminado", error: "No se pudo eliminar el cliente" },
        async () => {
          const { workspaceId } = ctx.viewer;
          const unlinkedIncomes = await ctx.db.income.count({
            where: { clientId: input.id, workspaceId },
          });
          const client = await ctx.db.client.delete({
            where: { id: input.id, workspaceId },
          });
          return { ...client, unlinkedIncomes };
        },
      ),
    ),
});
