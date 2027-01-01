import { z } from "zod";

import { respond } from "~/server/api/contract";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { changePassword, renameUser } from "~/server/auth/accounts";
import { nameInput, passwordInput } from "~/server/auth/inputs";

/** La cuenta de quien mira. No depende de ningún espacio. */
export const useAccount = createTRPCRouter({
  rename: protectedProcedure
    .input(z.object({ name: nameInput }))
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Nombre guardado", error: "No se pudo cambiar el nombre" },
        () => renameUser(ctx.db, ctx.session, input.name),
      ),
    ),

  changePassword: protectedProcedure
    .input(z.object({ current: passwordInput, next: passwordInput }))
    .mutation(({ input, ctx }) =>
      respond(
        { ok: "Contraseña cambiada", error: "No se pudo cambiar" },
        async () => {
          await changePassword(ctx.db, ctx.session, input);
          return { changed: true };
        },
      ),
    ),
});
