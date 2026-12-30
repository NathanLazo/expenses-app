import { RecurrenceUnit, RecurringStatus } from "@prisma/client";
import { z } from "zod";

import { isCivilDate } from "~/lib/civil-date";
import { afterResponse } from "~/server/after-response";
import { respond } from "~/server/api/contract";
import {
  createTRPCRouter,
  ledgerProcedure,
  workspaceProcedure,
  writeProcedure,
} from "~/server/api/trpc";
import { removeReminderEvents, syncReminders } from "~/server/calendar/service";
import { materializeDueCharges } from "~/server/recurring/charges";
import {
  createRecurring,
  deleteRecurring,
  listRecurring,
  listUpcomingCharges,
  removeReminder,
  setRecurringStatus,
  setReminder,
  updateRecurring,
} from "~/server/recurring/service";

const civilDateInput = z
  .string()
  .refine(isCivilDate, { message: "Usa el formato YYYY-MM-DD" });

const recurringInput = {
  name: z.string().trim().min(1).max(60),
  amount: z.number().finite().positive().max(1_000_000_000),
  /** IVA incluido en `amount`, igual que en un gasto. */
  iva: z.number().finite().nonnegative().nullish(),
  categoryId: z.string(),
  unit: z.nativeEnum(RecurrenceUnit),
  every: z.number().int().min(1).max(24),
  notes: z.string().max(200).nullish(),
};

export const useRecurring = createTRPCRouter({
  getAll: ledgerProcedure.query(({ ctx }) =>
    respond(
      {
        ok: "Suscripciones del espacio",
        error: "No se pudieron leer las suscripciones",
      },
      () => listRecurring(ctx.db, ctx.viewer),
    ),
  ),

  /** Los cobros que todavía no llegan, hasta el fin del periodo. */
  getPending: ledgerProcedure
    .input(z.object({ to: z.date() }))
    .query(({ input, ctx }) =>
      respond(
        {
          ok: "Cobros pendientes",
          error: "No se pudieron leer los cobros pendientes",
        },
        () => listUpcomingCharges(ctx.db, ctx.viewer, input.to),
      ),
    ),

  create: writeProcedure
    .input(z.object({ ...recurringInput, firstOn: civilDateInput }))
    .mutation(({ input, ctx }) =>
      respond(
        {
          ok: "Suscripción registrada",
          error: "No se pudo registrar la suscripción",
        },
        async () => {
          const item = await createRecurring(ctx.db, ctx.viewer, input);
          // Si el primer cobro ya pasó, sus gastos aparecen de una vez.
          await materializeDueCharges(ctx.db, ctx.viewer);
          return item;
        },
      ),
    ),

  update: writeProcedure
    .input(
      z.object({ id: z.string(), ...recurringInput, nextOn: civilDateInput }),
    )
    .mutation(({ input, ctx }) =>
      respond(
        {
          ok: "Suscripción actualizada",
          error: "No se pudo actualizar la suscripción",
        },
        async () => {
          const item = await updateRecurring(ctx.db, ctx.viewer, input);
          await materializeDueCharges(ctx.db, ctx.viewer);
          afterResponse("calendar", () =>
            syncReminders(ctx.db, { recurringId: item.id }),
          );
          return item;
        },
      ),
    ),

  setStatus: writeProcedure
    .input(z.object({ id: z.string(), status: z.nativeEnum(RecurringStatus) }))
    .mutation(({ input, ctx }) =>
      respond(
        {
          ok: "Suscripción actualizada",
          error: "No se pudo actualizar la suscripción",
        },
        async () => {
          const item = await setRecurringStatus(ctx.db, ctx.viewer, input);
          await materializeDueCharges(ctx.db, ctx.viewer);
          afterResponse("calendar", () =>
            syncReminders(ctx.db, { recurringId: item.id }),
          );
          return item;
        },
      ),
    ),

  delete: writeProcedure
    .input(z.object({ id: z.string() }))
    .mutation(({ input, ctx }) =>
      respond(
        {
          ok: "Suscripción eliminada",
          error: "No se pudo eliminar la suscripción",
        },
        async () => {
          const { reminders, ...deleted } = await deleteRecurring(
            ctx.db,
            ctx.viewer,
            input.id,
          );
          afterResponse("calendar", () =>
            removeReminderEvents(ctx.db, reminders),
          );
          return deleted;
        },
      ),
    ),

  /** El recordatorio es de quien lo pide, no de todo el espacio. */
  setReminder: writeProcedure
    .input(
      z.object({
        id: z.string(),
        // Google acepta 5 avisos por evento; dos fechas por dos medios son 4.
        daysBefore: z.array(z.number().int().min(0).max(28)).min(1).max(2),
        byEmail: z.boolean(),
      }),
    )
    .mutation(({ input, ctx }) =>
      respond(
        {
          ok: "Recordatorio guardado",
          error: "No se pudo guardar el recordatorio",
        },
        async () => {
          const { id } = await setReminder(ctx.db, ctx.viewer, input);
          // Aquí sí se espera a Google: quien lo pide quiere saber si quedó.
          await syncReminders(ctx.db, { id });

          return ctx.db.recurringReminder.findUniqueOrThrow({
            where: { id },
            select: { daysBefore: true, byEmail: true, syncStatus: true },
          });
        },
      ),
    ),

  removeReminder: workspaceProcedure
    .input(z.object({ id: z.string() }))
    .mutation(({ input, ctx }) =>
      respond(
        {
          ok: "Recordatorio quitado",
          error: "No se pudo quitar el recordatorio",
        },
        async () => {
          const reminders = await removeReminder(ctx.db, ctx.viewer, input.id);
          afterResponse("calendar", () =>
            removeReminderEvents(ctx.db, reminders),
          );
          return { removed: reminders.length };
        },
      ),
    ),
});
