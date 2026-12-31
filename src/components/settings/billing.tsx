"use client";

import { Check, Loader2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { ErrorState } from "~/components/common/error-state";
import { MeterBar } from "~/components/common/meter-bar";
import { RollingMoney } from "~/components/common/money";
import { Panel } from "~/components/common/panel";
import { SegmentedControl } from "~/components/common/segmented-control";
import { usePeriod } from "~/components/providers/period-provider";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { useAppSettings } from "~/hooks/use-app-settings";
import { withToasts } from "~/lib/api-errors";
import { type CivilDate, civilDaysBetween, civilToday } from "~/lib/civil-date";
import { formatCurrency, formatDayOfMonth } from "~/lib/format";
import { leaveTo } from "~/lib/leave";
import { AI_TURNS_PER_DAY, MAX_SEATS } from "~/lib/plan";
import { api, type RouterOutputs } from "~/trpc/react";

type Overview = NonNullable<
  RouterOutputs["useBilling"]["getOverview"]["result"]
>;
type Interval = "month" | "year";

const PER_INTERVAL: Record<Interval, string> = {
  month: "al mes",
  year: "al año",
};

const INCLUDED = [
  `Hasta ${MAX_SEATS} personas por el mismo precio`,
  "Suscripciones con avisos en Google Calendar",
  "Asistente que lee recibos y registra por ti",
  "Reportes, presupuestos y apartado de IVA",
];

export function Billing({
  isBackFromCheckout,
}: {
  isBackFromCheckout: boolean;
}) {
  const { data, isLoading, refetch } = api.useBilling.getOverview.useQuery();
  const isConfirming = useCheckoutReturn(isBackFromCheckout);

  if (isLoading) return <BillingSkeleton />;

  const overview = data?.result;
  if (!overview) {
    return (
      <section className="surface">
        <ErrorState
          title="No se pudo leer el plan"
          onRetry={() => void refetch()}
        />
      </section>
    );
  }

  return (
    <>
      <PlanPanel overview={overview} isConfirming={isConfirming} />
      <UsagePanel usage={overview.usage} />
    </>
  );
}

/** Al volver de pagar se le pregunta a Stripe en lugar de esperar su aviso. */
function useCheckoutReturn(isBack: boolean) {
  const router = useRouter();
  const hasAsked = useRef(false);
  const refresh = api.useBilling.refresh.useMutation(
    withToasts({
      error: "No se pudo confirmar el pago",
      onDone: ({ isActive }) => {
        if (isActive) toast.success("Plan activado");
        else
          toast.info("Stripe sigue confirmando el pago. Tarda unos segundos.");
      },
    }),
  );
  const { mutate } = refresh;

  useEffect(() => {
    if (!isBack || hasAsked.current) return;
    hasAsked.current = true;
    mutate();
    // Sin el parámetro, recargar la página no vuelve a dar las gracias.
    router.replace("/settings/billing", { scroll: false });
  }, [isBack, mutate, router]);

  return refresh.isPending;
}

type PlanCopy = { title: string; body: string; isWarning?: boolean };

function describePlan(
  { access, subscription, firstChargeAt }: Overview,
  today: CivilDate,
  timeZone: string | null,
): PlanCopy {
  const dayOf = (date: Date) => formatDayOfMonth(civilToday(timeZone, date));

  switch (access.reason) {
    case "EXEMPT":
      return {
        title: "Por cuenta de la casa",
        body: "Este espacio tiene todo incluido y no paga suscripción.",
      };
    case "BILLING_OFF":
      return {
        title: "Sin costo por ahora",
        body: "El cobro todavía no está activo: todo está incluido.",
      };
    case "TRIAL": {
      const days = access.trialEndsAt
        ? civilDaysBetween(today, civilToday(timeZone, access.trialEndsAt))
        : 0;
      return {
        title:
          days <= 0
            ? "La prueba termina hoy"
            : days === 1
              ? "Queda 1 día de prueba"
              : `Quedan ${days} días de prueba`,
        body: firstChargeAt
          ? `Si lo activas hoy, el primer cobro es hasta el ${dayOf(firstChargeAt)}.`
          : "Al activarlo se cobra el primer periodo.",
      };
    }
    case "EXPIRED": {
      const body =
        "Está en modo lectura: puedes ver y descargar todo, pero no registrar.";
      if (subscription && !subscription.isEnded) {
        return {
          title: "No se pudo cobrar",
          body: `${body} Actualiza la tarjeta para volver.`,
          isWarning: true,
        };
      }
      const end = subscription?.currentPeriodEnd ?? access.trialEndsAt;
      return {
        title: end
          ? `${subscription ? "El plan" : "La prueba"} terminó el ${dayOf(end)}`
          : "El espacio no tiene un plan activo",
        body,
      };
    }
    case "SUBSCRIBED": {
      const end = subscription?.currentPeriodEnd
        ? dayOf(subscription.currentPeriodEnd)
        : null;
      if (subscription?.status === "past_due") {
        return {
          title: "No se pudo cobrar",
          body: "Actualiza la tarjeta para no perder el acceso. Stripe lo vuelve a intentar en estos días.",
          isWarning: true,
        };
      }
      if (subscription?.cancelAtPeriodEnd) {
        return {
          title: end ? `Se cancela el ${end}` : "Cancelación programada",
          body: "Hasta entonces todo sigue igual. Después queda en modo lectura.",
          isWarning: true,
        };
      }
      return {
        title: "Plan activo",
        body: !end
          ? "Se renueva solo."
          : subscription?.status === "trialing"
            ? `El primer cobro es el ${end}.`
            : `Se renueva el ${end}.`,
      };
    }
  }
}

function PlanPanel({
  overview,
  isConfirming,
}: {
  overview: Overview;
  isConfirming: boolean;
}) {
  const { access, subscription, prices, canManage } = overview;
  const { timeZone } = useAppSettings();
  const { today } = usePeriod();
  const [interval, setInterval] = useState<Interval>("year");

  const isExempt =
    access.reason === "EXEMPT" || access.reason === "BILLING_OFF";
  const isSubscribed =
    !isExempt && subscription !== null && !subscription.isEnded;
  const canSubscribe = !isExempt && !isSubscribed;
  const shown: Interval = isSubscribed
    ? subscription?.interval === "year"
      ? "year"
      : "month"
    : interval;
  const price = canManage && !isExempt ? prices?.[shown] : undefined;
  const copy = describePlan(overview, today, timeZone);

  return (
    <section
      aria-label="Plan"
      className="surface grid overflow-hidden @2xl:grid-cols-[minmax(0,1fr)_17rem]"
    >
      <div className="flex min-w-0 flex-col gap-4 p-4">
        <div className="space-y-1">
          <h2 className="text-title flex items-center gap-2 font-medium">
            {copy.isWarning ? (
              <TriangleAlert
                aria-hidden
                className="text-destructive size-4 shrink-0"
              />
            ) : null}
            {copy.title}
          </h2>
          <p className="text-muted-foreground text-ui text-pretty">
            {copy.body}
          </p>
        </div>

        {price ? (
          <div className="space-y-1">
            {canSubscribe && prices ? (
              <SegmentedControl
                label="Cada cuánto pagar"
                value={interval}
                onValueChange={setInterval}
                options={[
                  { value: "month", label: "Mensual" },
                  { value: "year", label: "Anual" },
                ]}
                className="mb-3"
              />
            ) : null}
            <p className="flex flex-wrap items-baseline gap-x-2">
              <RollingMoney
                value={price.amount}
                currency={price.currency}
                className="text-hero -ml-0.5 font-medium tracking-tight"
              />
              <span className="text-muted-foreground text-ui">
                {price.currency} {PER_INTERVAL[shown]}
              </span>
            </p>
            {canSubscribe && prices ? (
              <p className="text-muted-foreground text-ui min-h-5 tabular-nums">
                {compareIntervals(prices, interval)}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
          {isConfirming ? (
            <p
              role="status"
              className="text-muted-foreground text-ui flex h-9 items-center gap-2"
            >
              <Loader2 aria-hidden className="size-4 animate-spin" />
              Confirmando tu pago con Stripe
            </p>
          ) : canSubscribe && canManage ? (
            <SubscribeButton interval={interval} />
          ) : isSubscribed && canManage ? (
            <ManageButton isUrgent={copy.isWarning} />
          ) : null}
          {!canManage && !isExempt ? (
            <p className="text-muted-foreground text-ui">
              Lo administra la cuenta dueña del espacio.
            </p>
          ) : null}
        </div>
      </div>

      <div className="border-t p-4 @2xl:border-t-0 @2xl:border-l">
        <h3 className="text-ui font-medium">Incluye</h3>
        <ul className="mt-3 space-y-2">
          {INCLUDED.map((item) => (
            <li key={item} className="text-ui flex gap-2 text-pretty">
              <Check
                aria-hidden
                className="text-muted-foreground mt-0.5 size-4 shrink-0"
              />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** "Equivale a $124.17 al mes, 17% menos" */
function compareIntervals(
  { month, year }: NonNullable<Overview["prices"]>,
  interval: Interval,
) {
  const saved = Math.round((1 - year.amount / (month.amount * 12)) * 100);
  const isComparable = month.currency === year.currency && saved > 0;

  if (interval === "year") {
    const monthly = formatCurrency(year.amount / 12, year.currency);
    return isComparable
      ? `Equivale a ${monthly} al mes, ${saved}% menos.`
      : `Equivale a ${monthly} al mes.`;
  }
  return isComparable ? `Con el pago anual ahorras ${saved}%.` : "";
}

const goTo = ({ url }: { url: string }) => leaveTo(url);

function SubscribeButton({ interval }: { interval: Interval }) {
  const checkout = api.useBilling.createCheckout.useMutation(
    withToasts({ error: "No se pudo abrir el pago", onDone: goTo }),
  );
  // Sigue ocupado mientras el navegador sale hacia Stripe.
  const isLeaving = checkout.isPending || checkout.data?.status === 200;

  return (
    <>
      <Button
        disabled={isLeaving}
        onClick={() => checkout.mutate({ interval })}
        className="relative w-full @md:w-auto"
      >
        <span className={isLeaving ? "opacity-0" : undefined}>
          Activar plan
        </span>
        {isLeaving ? <Loader2 className="absolute animate-spin" /> : null}
      </Button>
      <p className="text-muted-foreground text-ui">
        Pagas en Stripe y cancelas cuando quieras.
      </p>
    </>
  );
}

function ManageButton({ isUrgent }: { isUrgent?: boolean }) {
  const portal = api.useBilling.createPortal.useMutation(
    withToasts({ error: "No se pudo abrir el portal de pagos", onDone: goTo }),
  );
  const isLeaving = portal.isPending || portal.data?.status === 200;

  return (
    <>
      <Button
        variant={isUrgent ? "default" : "outline"}
        disabled={isLeaving}
        onClick={() => portal.mutate()}
        className="relative w-full @md:w-auto"
      >
        <span className={isLeaving ? "opacity-0" : undefined}>
          Administrar pago
        </span>
        {isLeaving ? <Loader2 className="absolute animate-spin" /> : null}
      </Button>
      <p className="text-muted-foreground text-ui">
        Tarjeta, recibos y cancelación, en Stripe.
      </p>
    </>
  );
}

function UsagePanel({ usage }: { usage: Overview["usage"] }) {
  return (
    <Panel title="Uso">
      <dl className="grid divide-y border-t @2xl:grid-cols-2 @2xl:divide-x @2xl:divide-y-0">
        <UsageRow
          label={
            <Link
              href="/settings/members"
              className="focus-visible:ring-ring/50 rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-[3px]"
            >
              Lugares
            </Link>
          }
          used={usage.seats}
          max={MAX_SEATS}
        />
        <UsageRow
          label="Respuestas del asistente hoy"
          used={usage.aiToday}
          max={AI_TURNS_PER_DAY}
        />
      </dl>
    </Panel>
  );
}

function UsageRow({
  label,
  used,
  max,
}: {
  label: React.ReactNode;
  used: number;
  max: number;
}) {
  return (
    <div className="space-y-2 px-4 py-4">
      <div className="text-ui flex items-baseline justify-between gap-4">
        <dt className="text-muted-foreground">{label}</dt>
        <dd className="font-medium tabular-nums">
          {used} de {max}
        </dd>
      </div>
      <MeterBar ratio={used / max} />
    </div>
  );
}

export function BillingSkeleton() {
  return (
    <section
      aria-hidden
      className="surface grid @2xl:grid-cols-[minmax(0,1fr)_17rem]"
    >
      <div className="space-y-4 p-4">
        <div className="space-y-2">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-3.5 w-64 max-w-full" />
        </div>
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-12 w-56" />
        <Skeleton className="h-9 w-32" />
      </div>
      <div className="space-y-3 border-t p-4 @2xl:border-t-0 @2xl:border-l">
        <Skeleton className="h-3.5 w-16" />
        {INCLUDED.map((item) => (
          <Skeleton key={item} className="h-3.5 w-full" />
        ))}
      </div>
    </section>
  );
}
