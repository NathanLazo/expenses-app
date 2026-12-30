import { z } from "zod";

import { respond } from "~/server/api/contract";
import {
  createTRPCRouter,
  ownerProcedure,
  workspaceProcedure,
} from "~/server/api/trpc";
import {
  createCheckout,
  createPortal,
  getBillingOverview,
  syncWorkspace,
} from "~/server/billing/service";

export const useBilling = createTRPCRouter({
  getOverview: workspaceProcedure.query(({ ctx }) =>
    respond({ ok: "Plan del espacio", error: "No se pudo leer el plan" }, () =>
      getBillingOverview(ctx.db, ctx.viewer),
    ),
  ),

  /** El precio lo pone el servidor: del cliente sólo llega cada cuánto pagar. */
  createCheckout: ownerProcedure
    .input(z.object({ interval: z.enum(["month", "year"]) }))
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Página de pago lista", error: "No se pudo abrir el pago" },
        () => createCheckout(ctx.db, ctx.viewer, input.interval),
      ),
    ),

  createPortal: ownerProcedure.mutation(({ ctx }) =>
    respond(
      { ok: "Portal listo", error: "No se pudo abrir el portal de pagos" },
      () => createPortal(ctx.db, ctx.viewer),
    ),
  ),

  refresh: ownerProcedure.mutation(({ ctx }) =>
    respond(
      { ok: "Plan actualizado", error: "No se pudo confirmar el pago" },
      async () => {
        await syncWorkspace(ctx.db, ctx.viewer.workspaceId);
        return { refreshed: true };
      },
    ),
  ),
});
