import { respond } from "~/server/api/contract";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import {
  disconnectCalendar,
  getCalendarStatus,
  syncReminders,
} from "~/server/calendar/service";

/** La conexión es de la persona, no del espacio: sirve en todos los suyos. */
export const useCalendar = createTRPCRouter({
  getStatus: protectedProcedure.query(({ ctx }) =>
    respond(
      {
        ok: "Estado del calendario",
        error: "No se pudo leer el estado del calendario",
      },
      () => getCalendarStatus(ctx.db, ctx.session.user.id),
    ),
  ),

  /** Vuelve a mandar a Google los recordatorios que fallaron o faltan. */
  retry: protectedProcedure.mutation(({ ctx }) =>
    respond(
      {
        ok: "Recordatorios sincronizados",
        error: "No se pudieron sincronizar los recordatorios",
      },
      async () => {
        const where = {
          userId: ctx.session.user.id,
          syncStatus: { not: "SYNCED" as const },
        };
        await syncReminders(ctx.db, where);
        return { pending: await ctx.db.recurringReminder.count({ where }) };
      },
    ),
  ),

  disconnect: protectedProcedure.mutation(({ ctx }) =>
    respond(
      {
        ok: "Calendario desconectado",
        error: "No se pudo desconectar el calendario",
      },
      async () => {
        await disconnectCalendar(ctx.db, ctx.session.user.id);
        return { disconnected: true };
      },
    ),
  ),
});
