"use client";

import { ArrowLeft, Archive, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { signOutAction } from "~/app/(auth)/login/actions";
import { useStones } from "~/components/auth/auth-scene";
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
import { isOkResult } from "~/lib/api-types";
import { CURRENCIES, type CurrencyCode } from "~/lib/format";
import { TRIAL_DAYS } from "~/lib/plan";
import {
  currencyForTimeZone,
  deviceTimeZone,
  timeZoneCity,
} from "~/lib/time-zone";
import { api, type RouterOutputs } from "~/trpc/react";

type Onboarding = NonNullable<
  RouterOutputs["useWorkspaces"]["getOnboarding"]["result"]
>;

type OnboardingFormProps = {
  firstName: string | null;
  email: string;
  hasWorkspace: boolean;
  legacy: Onboarding["legacy"];
  invitations: Onboarding["invitations"];
  hasTrial: boolean;
};

/** Cambiar de espacio cambia todos los datos: se entra con una carga completa
 *  para no arrastrar nada de lo que hubiera en memoria. */
const enterApp = () => window.location.assign("/");

const plural = (count: number, one: string, many: string) =>
  `${count.toLocaleString("es-MX")} ${count === 1 ? one : many}`;

export function OnboardingForm({
  firstName,
  email,
  hasWorkspace,
  legacy,
  invitations,
  hasTrial,
}: OnboardingFormProps) {
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>("MXN");
  const [timeZone, setTimeZone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // La zona sólo se conoce en el navegador; leerla al renderizar rompería la
  // hidratación.
  useEffect(() => {
    const zone = deviceTimeZone();
    setTimeZone(zone);
    setCurrency(currencyForTimeZone(zone));
  }, []);

  const completeStack = useStones(
    2 + (name.trim() ? 1 : 0) + (timeZone ? 1 : 0),
  );

  const create = api.useWorkspaces.create.useMutation({
    onSuccess: (data) => {
      if (!isOkResult(data)) {
        setError(data.message);
        return;
      }
      completeStack();
      enterApp();
    },
    onError: () => setError("No se pudo crear el espacio. Inténtalo de nuevo."),
  });
  const isLeaving = create.isPending || create.data?.status === 200;

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-heading leading-tight tracking-tight text-balance">
          {hasWorkspace
            ? "Un espacio más"
            : firstName
              ? `Hola, ${firstName}`
              : "Crea tu espacio"}
        </h1>
        <p className="text-muted-foreground text-pretty">
          Un espacio junta los gastos de una casa, un viaje o un negocio.
          Después puedes invitar a más personas.
        </p>
      </header>

      {invitations.length > 0 ? (
        <InvitationList invitations={invitations} />
      ) : null}

      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) {
            setError("Ponle un nombre al espacio");
            return;
          }
          setError(null);
          create.mutate({
            name: name.trim(),
            currency,
            timeZone: timeZone ?? deviceTimeZone(),
          });
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="nombre">Nombre del espacio</Label>
          <Input
            id="nombre"
            autoFocus
            autoComplete="off"
            maxLength={40}
            placeholder="Casa"
            className="h-11 md:text-base"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "nombre-error" : undefined}
          />
          {error ? (
            <p
              id="nombre-error"
              role="alert"
              className="text-destructive text-ui"
            >
              {error}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="moneda">Moneda</Label>
          <Select
            value={currency}
            onValueChange={(value) => setCurrency(value as CurrencyCode)}
          >
            <SelectTrigger
              id="moneda"
              className="w-full text-base data-[size=default]:h-11"
              aria-describedby="moneda-ayuda"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCIES.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p
            id="moneda-ayuda"
            className="text-muted-foreground text-ui min-h-5 text-pretty"
          >
            {timeZone
              ? `Los días se cuentan con la hora de ${timeZoneCity(timeZone)}.`
              : null}
          </p>
        </div>

        {legacy ? (
          <div className="bg-muted text-ui flex items-start gap-3 rounded-lg p-3">
            <Archive className="text-muted-foreground mt-0.5 size-4 shrink-0" />
            <p>
              Aquí se guardará lo que ya tenías:{" "}
              {[
                plural(legacy.expenses, "gasto", "gastos"),
                plural(legacy.incomes, "ingreso", "ingresos"),
                plural(legacy.categories, "categoría", "categorías"),
              ].join(", ")}
              .
            </p>
          </div>
        ) : null}

        <div className="space-y-3">
          <Button
            type="submit"
            className="relative h-11 w-full text-base"
            disabled={isLeaving}
          >
            Crear espacio
            {isLeaving ? (
              <Loader2 className="absolute right-4 animate-spin" />
            ) : null}
          </Button>
          {hasTrial ? (
            <p className="text-muted-foreground text-ui text-center">
              {TRIAL_DAYS} días gratis, sin tarjeta.
            </p>
          ) : null}
        </div>
      </form>

      {hasWorkspace ? (
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="text-muted-foreground -ml-2.5"
        >
          <Link href="/">
            <ArrowLeft />
            Volver
          </Link>
        </Button>
      ) : (
        <SignedInAs email={email} />
      )}
    </div>
  );
}

export function SignedInAs({ email }: { email: string }) {
  return (
    <form
      action={signOutAction}
      className="text-muted-foreground text-ui flex flex-wrap items-center gap-x-1"
    >
      Entraste como
      <span className="text-foreground wrap-anywhere">{email}</span>
      <button
        type="submit"
        className="hover:text-foreground focus-visible:ring-ring/50 rounded-sm underline underline-offset-4 transition-colors outline-none focus-visible:ring-[3px]"
      >
        Usar otra cuenta
      </button>
    </form>
  );
}

function InvitationList({
  invitations,
}: {
  invitations: Onboarding["invitations"];
}) {
  const [items, setItems] = useState(invitations);
  const accept = api.useMembers.acceptInvitation.useMutation({
    onSuccess: (data) => {
      if (isOkResult(data)) enterApp();
      else toast.error(data.message);
    },
    onError: () => toast.error("No se pudo aceptar la invitación"),
  });
  const decline = api.useMembers.declineInvitation.useMutation({
    onSuccess: (data, { id }) => {
      if (!isOkResult(data)) {
        toast.error(data.message);
        return;
      }
      setItems((current) => current.filter((item) => item.id !== id));
    },
    onError: () => toast.error("No se pudo rechazar la invitación"),
  });
  const isPending = accept.isPending || decline.isPending;

  if (items.length === 0) return null;

  return (
    <section aria-label="Invitaciones" className="divide-y rounded-lg border">
      {items.map((invitation) => (
        <div key={invitation.id} className="space-y-3 p-4">
          <p className="text-ui">
            <span className="font-medium">
              {invitation.inviterName ?? "Alguien"}
            </span>{" "}
            te invitó a{" "}
            <span className="font-medium">{invitation.workspaceName}</span>
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={isPending}
              onClick={() => accept.mutate({ id: invitation.id })}
            >
              Unirme
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={isPending}
              onClick={() => decline.mutate({ id: invitation.id })}
            >
              Rechazar
            </Button>
          </div>
        </div>
      ))}
    </section>
  );
}
