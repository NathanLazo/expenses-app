"use client";

import { useTransition } from "react";
import { toast } from "sonner";

import { endSession } from "~/app/(auth)/actions";
import { leaveTo } from "~/lib/leave";
import { clearPrivateCache } from "~/lib/private-cache";

/** Cierra la sesión sin dejar en el equipo datos que otra cuenta pueda ver: la
 *  carga completa vacía la memoria y antes se borra lo guardado en disco. */
export function useSignOut(nextPage = "/login") {
  const [isPending, startTransition] = useTransition();

  const signOut = () =>
    startTransition(async () => {
      try {
        await endSession();
        await clearPrivateCache();
        leaveTo(nextPage);
      } catch {
        toast.error("No se pudo cerrar la sesión");
      }
    });

  return { signOut, isPending };
}
