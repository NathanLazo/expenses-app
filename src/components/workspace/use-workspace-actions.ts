"use client";

import { toast } from "sonner";

import { isOkResult } from "~/lib/api-types";
import { errorMessage } from "~/lib/api-errors";
import { api } from "~/trpc/react";

/** Cambiar de espacio cambia todos los datos: se vuelve a entrar con una carga
 *  completa para que no quede nada del anterior en memoria. */
const reenter = () => window.location.assign("/");

export function useWorkspaceActions() {
  const switchTo = api.useWorkspaces.switch.useMutation({
    onSuccess: (data) =>
      isOkResult(data) ? reenter() : toast.error(data.message),
    onError: (error) =>
      toast.error(errorMessage(error, "No se pudo cambiar de espacio")),
  });
  const join = api.useMembers.acceptInvitation.useMutation({
    onSuccess: (data) =>
      isOkResult(data) ? reenter() : toast.error(data.message),
    onError: (error) =>
      toast.error(errorMessage(error, "No se pudo aceptar la invitación")),
  });

  return {
    switchTo: (id: string) => switchTo.mutate({ id }),
    join: (id: string) => join.mutate({ id }),
    isPending: switchTo.isPending || join.isPending,
  };
}
