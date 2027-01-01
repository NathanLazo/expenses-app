"use client";

import {
  Archive,
  ArrowLeft,
  Loader2,
  type LucideIcon,
  Mail,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { useStones } from "~/components/auth/auth-scene";
import { SceneHeader } from "~/components/auth/scene-layout";
import { Field, fieldProps } from "~/components/forms/field";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { useSignOut } from "~/hooks/use-sign-out";
import { isOkResult } from "~/lib/api-types";
import { CURRENCIES, type CurrencyCode } from "~/lib/format";
import { leaveTo } from "~/lib/leave";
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
  isInvited: Onboarding["isInvited"];
  hasTrial: boolean;
};

const plural = (count: number, one: string, many: string) =>
  `${count.toLocaleString("es-MX")} ${count === 1 ? one : many}`;

export function OnboardingForm({
  firstName,
  email,
  hasWorkspace,
  legacy,
  isInvited,
  hasTrial,
}: OnboardingFormProps) {
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>("MXN");
  const [timeZone, setTimeZone] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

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
      if (!isOkResult(data)) return;
      completeStack();
      leaveTo("/");
    },
  });
  const isLeaving = create.isPending || create.data?.status === 200;
  const failure = create.isError
    ? "No se pudo crear. Inténtalo de nuevo."
    : isLeaving
      ? null
      : create.data?.message;

  return (
    <div className="space-y-8">
      <SceneHeader
        title={
          hasWorkspace
            ? "Un espacio más"
            : firstName
              ? `Hola, ${firstName}`
              : "Crea tu espacio"
        }
      >
        Un espacio junta los gastos de una casa, un viaje o un negocio. Después
        puedes invitar a más personas.
      </SceneHeader>

      {isInvited ? (
        <Note icon={Mail}>
          Te invitaron a un espacio. Para unirte, abre el enlace que te
          mandaron.
        </Note>
      ) : null}

      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) {
            setProblem("Ponle un nombre al espacio");
            return;
          }
          create.mutate({
            name: name.trim(),
            currency,
            timeZone: timeZone ?? deviceTimeZone(),
          });
        }}
      >
        <Field id="nombre" label="Nombre del espacio" problem={problem}>
          <Input
            {...fieldProps("nombre", problem)}
            autoFocus
            autoComplete="off"
            maxLength={40}
            placeholder="Casa"
            className="h-11 md:text-base"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setProblem(null);
            }}
          />
        </Field>

        <Field
          id="moneda"
          label="Moneda"
          problem={null}
          help={
            timeZone
              ? `Los días se cuentan con la hora de ${timeZoneCity(timeZone)}.`
              : null
          }
        >
          <Select
            value={currency}
            onValueChange={(value) => setCurrency(value as CurrencyCode)}
          >
            <SelectTrigger
              {...fieldProps("moneda", null)}
              className="w-full text-base data-[size=default]:h-11"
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
        </Field>

        {legacy ? (
          <Note icon={Archive}>
            Aquí se guardará lo que ya tenías:{" "}
            {[
              plural(legacy.expenses, "gasto", "gastos"),
              plural(legacy.incomes, "ingreso", "ingresos"),
              plural(legacy.categories, "categoría", "categorías"),
            ].join(", ")}
            .
          </Note>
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
          {/* Alto fijo: en escritorio la columna va centrada y se movería toda. */}
          <div className="text-ui min-h-5 text-center">
            {failure ? (
              <p key="failure" role="alert" className="text-destructive">
                {failure}
              </p>
            ) : hasTrial ? (
              <p className="text-muted-foreground">
                {TRIAL_DAYS} días gratis, sin tarjeta.
              </p>
            ) : null}
          </div>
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

function Note({
  icon: Icon,
  children,
}: {
  icon: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-muted text-ui flex items-start gap-3 rounded-lg p-3">
      <Icon className="text-muted-foreground mt-0.5 size-4 shrink-0" />
      <p className="text-pretty">{children}</p>
    </div>
  );
}

function SignedInAs({ email }: { email: string }) {
  const { signOut, isPending } = useSignOut();
  return (
    <p className="text-muted-foreground text-ui flex flex-wrap items-center gap-x-1">
      Entraste como
      <span className="text-foreground wrap-anywhere">{email}</span>
      <button
        type="button"
        disabled={isPending}
        onClick={signOut}
        className="hover:text-foreground focus-visible:ring-ring/50 rounded-sm underline underline-offset-4 transition-colors outline-none focus-visible:ring-[3px]"
      >
        Usar otra cuenta
      </button>
    </p>
  );
}
