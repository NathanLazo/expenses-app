"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";

import { useStones } from "~/components/auth/auth-scene";
import { SceneHeader } from "~/components/auth/scene-layout";
import { Button } from "~/components/ui/button";
import { useSignOut } from "~/hooks/use-sign-out";
import { isOkResult } from "~/lib/api-types";
import { leaveTo } from "~/lib/leave";
import { api, type RouterOutputs } from "~/trpc/react";

type Invitation = NonNullable<
  RouterOutputs["useMembers"]["getInvitation"]["result"]
>;
type InState<State> = Extract<Invitation, { state: State }>;

const ACTION_CLASS = "relative h-11 w-full text-base";

/** Sin sesión no se llega aquí: la página manda a entrar o a registrarse. */
export function InviteView({
  invitation,
}: {
  invitation: Exclude<Invitation, InState<"signed-out">>;
}) {
  switch (invitation.state) {
    case "missing":
      return <Missing />;
    case "wrong-account":
      return <WrongAccount signedInAs={invitation.signedInAs} />;
    case "ready":
      return <Ready invitation={invitation} />;
  }
}

function Missing() {
  useStones(3);
  return (
    <div className="space-y-8">
      <SceneHeader title="Esta invitación ya no sirve">
        Venció, se canceló o ya se usó. Pide que te manden una nueva.
      </SceneHeader>
      <Button asChild className={ACTION_CLASS}>
        <Link href="/">Ir al inicio</Link>
      </Button>
    </div>
  );
}

function WrongAccount({ signedInAs }: { signedInAs: string }) {
  useStones(3);
  // Quien entre con el otro correo vuelve a esta misma invitación.
  const { signOut, isPending } = useSignOut(usePathname());

  return (
    <div className="space-y-8">
      <SceneHeader title="Es para otra cuenta">
        Entraste como{" "}
        <span className="text-foreground wrap-anywhere">{signedInAs}</span> y la
        invitación llegó a otro correo.
      </SceneHeader>
      <div className="space-y-3">
        <Button className={ACTION_CLASS} disabled={isPending} onClick={signOut}>
          Entrar con otra cuenta
          {isPending ? (
            <Loader2 className="absolute right-4 animate-spin" />
          ) : null}
        </Button>
        <Button asChild variant="ghost" className={ACTION_CLASS}>
          <Link href="/">Ir al inicio</Link>
        </Button>
      </div>
    </div>
  );
}

function Ready({ invitation }: { invitation: InState<"ready"> }) {
  const completeStack = useStones(4);
  const router = useRouter();

  const accept = api.useMembers.acceptInvitation.useMutation({
    onSuccess: (data) => {
      if (!isOkResult(data)) {
        toast.error(data.message);
        return;
      }
      completeStack();
      leaveTo("/");
    },
    onError: () => toast.error("No se pudo aceptar la invitación"),
  });
  const decline = api.useMembers.declineInvitation.useMutation({
    onSuccess: (data) =>
      isOkResult(data) ? router.replace("/") : toast.error(data.message),
    onError: () => toast.error("No se pudo rechazar la invitación"),
  });
  const isJoining = accept.isPending || accept.data?.status === 200;

  return (
    <div className="space-y-8">
      <SceneHeader title={`Únete a ${invitation.workspaceName}`}>
        {invitation.inviterName ?? "Alguien"} te invitó
        {invitation.role === "ADMIN"
          ? " como administrador. Podrás registrar movimientos, cambiar ajustes e invitar a más personas."
          : ". Podrás ver y registrar gastos, ingresos y suscripciones."}
      </SceneHeader>
      <div className="space-y-3">
        <Button
          className={ACTION_CLASS}
          disabled={isJoining || decline.isPending}
          onClick={() => accept.mutate({ id: invitation.id })}
        >
          Unirme
          {isJoining ? (
            <Loader2 className="absolute right-4 animate-spin" />
          ) : null}
        </Button>
        <Button
          variant="ghost"
          className={ACTION_CLASS}
          disabled={isJoining || decline.isPending}
          onClick={() => decline.mutate({ id: invitation.id })}
        >
          Rechazar
        </Button>
      </div>
    </div>
  );
}
