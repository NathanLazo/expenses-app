import { z } from "zod";

import { isTimeZone } from "~/lib/civil-date";
import { CURRENCIES } from "~/lib/format";
import { respond } from "~/server/api/contract";
import {
  adminWriteProcedure,
  createTRPCRouter,
  workspaceProcedure,
} from "~/server/api/trpc";

export const currencyInput = z
  .string()
  .refine((value) => CURRENCIES.some((currency) => currency.value === value), {
    message: "Moneda no disponible",
  });

export const timeZoneInput = z
  .string()
  .max(64)
  .refine(isTimeZone, { message: "Zona horaria no válida" });

export const useSettings = createTRPCRouter({
  get: workspaceProcedure.query(({ ctx }) =>
    respond(
      {
        ok: "Configuración del espacio",
        error: "No se pudo leer la configuración",
      },
      () =>
        ctx.db.appSettings.findUnique({
          where: { workspaceId: ctx.viewer.workspaceId },
        }),
    ),
  ),

  update: adminWriteProcedure
    .input(
      z.object({
        cycleStartDay: z.number().int().min(1).max(28).optional(),
        // `null` quita el presupuesto; `undefined` lo deja como estaba.
        monthlyBudget: z
          .number()
          .finite()
          .positive()
          .max(1_000_000_000)
          .nullish(),
        currency: currencyInput.optional(),
        timeZone: timeZoneInput.optional(),
      }),
    )
    .mutation(({ input, ctx }) =>
      respond(
        {
          ok: "Configuración guardada",
          error: "No se pudo guardar la configuración",
        },
        () => {
          const { workspaceId } = ctx.viewer;
          return ctx.db.appSettings.upsert({
            where: { workspaceId },
            update: input,
            create: { workspaceId, ...input },
          });
        },
      ),
    ),
});
