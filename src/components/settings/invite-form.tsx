"use client";

import { Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { errorMessage } from "~/lib/api-errors";
import { suggestEmail } from "~/lib/email-typo";
import { parseEmails } from "~/lib/emails";
import { INVITATION_DAYS } from "~/lib/plan";
import { ASSIGNABLE_ROLES, ROLE_LABELS } from "~/lib/roles";
import { api } from "~/trpc/react";

type Role = (typeof ASSIGNABLE_ROLES)[number];

/** Invita por correo, a una persona o a varias pegadas de corrido. */
export function InviteForm({ seatsLeft }: { seatsLeft: number }) {
  const { isOwner } = useWorkspace();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [role, setRole] = useState<Role>("MEMBER");
  const [error, setError] = useState<string | null>(null);
  const [isLeft, setIsLeft] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const invite = api.useMembers.invite.useMutation();

  const isFull = seatsLeft <= 0;
  const suggestion = isLeft && !error ? suggestEmail(text) : null;

  const send = async () => {
    const { valid, invalid } = parseEmails(text);
    if (invalid.length > 0) {
      setError(`Revisa este correo: ${invalid[0]}`);
      return;
    }
    if (valid.length === 0) {
      setError("Escribe al menos un correo");
      return;
    }
    if (valid.length > seatsLeft) {
      setError(
        seatsLeft === 1
          ? "Sólo queda 1 lugar en el espacio"
          : `Sólo quedan ${seatsLeft} lugares en el espacio`,
      );
      return;
    }

    setIsSending(true);
    setError(null);
    const sent: { email: string; url: string; emailed: boolean }[] = [];
    const failed: { email: string; reason: string }[] = [];

    // De una en una: cada alta cuenta los lugares que dejó la anterior.
    for (const email of valid) {
      try {
        const data = await invite.mutateAsync({ email, role });
        if (data.result) sent.push(data.result);
        else failed.push({ email, reason: data.message });
      } catch (cause) {
        failed.push({
          email,
          reason: errorMessage(cause, "No se pudo invitar"),
        });
      }
    }

    setIsSending(false);
    // Lo que falló se queda en el campo para corregirlo sin volver a escribir.
    setText(failed.map(({ email }) => email).join(", "));
    setError(
      failed[0]
        ? failed.length === 1
          ? failed[0].reason
          : `${failed.length} no se pudieron invitar. ${failed[0].reason}`
        : null,
    );
    if (sent.length > 0) announce(sent);
    input.current?.focus();
  };

  return (
    <form
      noValidate
      className="space-y-2 border-t px-4 py-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isSending) void send();
      }}
    >
      <Label htmlFor="invitar">Invitar por correo</Label>
      <div className="grid gap-2 @lg:flex">
        <Input
          ref={input}
          id="invitar"
          type="email"
          multiple
          inputMode="email"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          disabled={isFull}
          readOnly={isSending}
          className="@lg:flex-1"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setError(null);
            setIsLeft(false);
          }}
          onBlur={() => setIsLeft(true)}
          aria-invalid={error ? true : undefined}
          aria-describedby="invitar-ayuda"
        />
        <div className="flex gap-2">
          {isOwner ? (
            <Select
              value={role}
              disabled={isFull}
              onValueChange={(value) => setRole(value as Role)}
            >
              <SelectTrigger
                aria-label="Rol de quien invitas"
                className="flex-1 @lg:w-40 @lg:flex-none"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {ASSIGNABLE_ROLES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {ROLE_LABELS[value]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          <Button
            type="submit"
            disabled={isFull || isSending}
            className="relative flex-1 @lg:flex-none"
          >
            <span className={isSending ? "opacity-0" : undefined}>Invitar</span>
            {isSending ? <Loader2 className="absolute animate-spin" /> : null}
          </Button>
        </div>
      </div>

      <p
        id="invitar-ayuda"
        aria-live="polite"
        className="text-muted-foreground text-ui text-pretty"
      >
        {error ? (
          <span className="text-destructive">{error}</span>
        ) : suggestion ? (
          <>
            ¿Quisiste decir{" "}
            <button
              type="button"
              className="text-foreground focus-visible:ring-ring/50 rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-[3px]"
              onClick={() => {
                setText(suggestion);
                input.current?.focus();
              }}
            >
              {suggestion}
            </button>
            ?
          </>
        ) : isFull ? (
          "Ya no quedan lugares. Quita a alguien o cancela una invitación."
        ) : role === "ADMIN" ? (
          "Un administrador además invita personas y cambia la configuración."
        ) : (
          `El enlace dura ${INVITATION_DAYS} días. Puedes escribir varios correos.`
        )}
      </p>
    </form>
  );
}

/** Sin correo configurado, o si el envío falla, la invitación vale igual: se
 *  comparte el enlace a mano. */
function announce(sent: { email: string; url: string; emailed: boolean }[]) {
  const [first] = sent;
  const isAllEmailed = sent.every(({ emailed }) => emailed);

  if (isAllEmailed) {
    toast.success(
      sent.length === 1
        ? `Invitación enviada a ${first?.email}`
        : `${sent.length} invitaciones enviadas`,
    );
    return;
  }
  toast.warning(
    sent.length === 1 ? "Invitación creada" : "Invitaciones creadas",
    {
      description: "El correo no salió. Comparte el enlace desde la lista.",
    },
  );
}
