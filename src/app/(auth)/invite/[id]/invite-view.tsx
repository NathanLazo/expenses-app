"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { SignedInAs } from "~/app/(auth)/onboarding/onboarding-form";
import { useStones } from "~/components/auth/auth-scene";
import { SceneHeader } from "~/components/auth/scene-layout";
import { Button } from "~/components/ui/button";
import { isOkResult } from "~/lib/api-types";
import { leaveTo } from "~/lib/leave";
import { api, type RouterOutputs } from "~/trpc/react";

type Invitation = NonNullable<
  RouterOutputs["useMembers"]["getInvitation"]["result"]
>;

const COPY = {
  missing: {
    title: "Esta invitación ya no sirve",
    body: "Venció, se canceló o ya se usó. Pide que te manden una nueva.",
  },
  "wrong-account": {
    title: "Es para otra cuenta",
    body: "La invitación llegó a un correo distinto. Entra con ese correo para aceptarla.",
  },
} as const;

export function InviteView({
  invitation,
  email,
}: {
  invitation: Invitation;
  email: string;
}) {
  const completeStack = useStones(invitation.state === "ready" ? 4 : 3);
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
    onSuccess: () => router.replace("/"),
    onError: () => toast.error("No se pudo rechazar la invitación"),
  });
  const isPending =
    accept.isPending || decline.isPending || accept.data?.status === 200;

  if (invitation.state !== "ready") {
    const { title, body } = COPY[invitation.state];
    return (
      <div className="space-y-8">
        <SceneHeader title={title}>{body}</SceneHeader>
        {invitation.state === "missing" ? (
          <Button asChild className="h-11 w-full text-base">
            <Link href="/">Ir al inicio</Link>
          </Button>
        ) : null}
        <SignedInAs email={email} />
      </div>
    );
  }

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
          className="relative h-11 w-full text-base"
          disabled={isPending}
          onClick={() => accept.mutate({ id: invitation.id })}
        >
          Unirme
          {accept.isPending || accept.data?.status === 200 ? (
            <Loader2 className="absolute right-4 animate-spin" />
          ) : null}
        </Button>
        <Button
          variant="ghost"
          className="h-11 w-full text-base"
          disabled={isPending}
          onClick={() => decline.mutate({ id: invitation.id })}
        >
          Rechazar
        </Button>
      </div>
      <SignedInAs email={email} />
    </div>
  );
}
