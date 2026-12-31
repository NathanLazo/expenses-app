import { MemberRole } from "@prisma/client";
import { z } from "zod";

import { afterResponse } from "~/server/after-response";
import { respond } from "~/server/api/contract";
import {
  adminProcedure,
  adminWriteProcedure,
  createTRPCRouter,
  ownerProcedure,
  protectedProcedure,
  publicProcedure,
  workspaceProcedure,
} from "~/server/api/trpc";
import { emailInput } from "~/server/auth/inputs";
import { removeReminderEvents } from "~/server/calendar/service";
import {
  acceptInvitation,
  declineInvitation,
  getInvitation,
  inviteMember,
  leaveWorkspace,
  listMembers,
  removeMember,
  revokeInvitation,
  updateMemberRole,
} from "~/server/workspace/members";

const idInput = z.object({ id: z.string() });

export const useMembers = createTRPCRouter({
  getAll: workspaceProcedure.query(({ ctx }) =>
    respond({ ok: "Miembros", error: "No se pudieron leer los miembros" }, () =>
      listMembers(ctx.db, ctx.viewer),
    ),
  ),

  invite: adminWriteProcedure
    .input(
      z.object({
        email: emailInput,
        role: z.nativeEnum(MemberRole),
      }),
    )
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Invitación creada", error: "No se pudo crear la invitación" },
        () =>
          inviteMember(ctx.db, ctx.viewer, {
            ...input,
            inviterName: ctx.session.user.name ?? ctx.session.user.email,
          }),
      ),
    ),

  revokeInvitation: adminProcedure
    .input(z.object({ email: emailInput }))
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Invitación cancelada", error: "No se pudo cancelar" },
        () => revokeInvitation(ctx.db, ctx.viewer, input.email),
      ),
    ),

  updateRole: ownerProcedure
    .input(z.object({ userId: z.string(), role: z.nativeEnum(MemberRole) }))
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Rol actualizado", error: "No se pudo cambiar el rol" },
        () => updateMemberRole(ctx.db, ctx.viewer, input),
      ),
    ),

  remove: adminProcedure
    .input(z.object({ userId: z.string() }))
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Persona quitada", error: "No se pudo quitar a esa persona" },
        async () => {
          const reminders = await removeMember(
            ctx.db,
            ctx.viewer,
            input.userId,
          );
          afterResponse("calendar", () =>
            removeReminderEvents(ctx.db, reminders),
          );
          return { userId: input.userId };
        },
      ),
    ),

  leave: workspaceProcedure.mutation(({ ctx }) =>
    respond(
      { ok: "Saliste del espacio", error: "No se pudo salir del espacio" },
      async () => {
        const reminders = await leaveWorkspace(ctx.db, ctx.viewer);
        afterResponse("calendar", () =>
          removeReminderEvents(ctx.db, reminders),
        );
        return { left: true };
      },
    ),
  ),

  /** Pública: quien abre el enlace puede no tener cuenta todavía. */
  getInvitation: publicProcedure
    .input(idInput)
    .query(({ input, ctx }) =>
      respond(
        { ok: "Invitación", error: "No se pudo leer la invitación" },
        () => getInvitation(ctx.db, ctx.session, input.id),
      ),
    ),

  acceptInvitation: protectedProcedure
    .input(idInput)
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Bienvenida", error: "No se pudo aceptar la invitación" },
        () => acceptInvitation(ctx.db, ctx.session, input.id),
      ),
    ),

  declineInvitation: protectedProcedure
    .input(idInput)
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Invitación rechazada", error: "No se pudo rechazar" },
        () => declineInvitation(ctx.db, ctx.session, input.id),
      ),
    ),
});
