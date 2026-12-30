"use client";

import { Plus, Repeat2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "~/components/common/empty-state";
import { ErrorState } from "~/components/common/error-state";
import { CHIP_CLASS } from "~/components/forms/chip";
import { Page } from "~/components/layout/page";
import {
  CalendarConnection,
  type CalendarStatus,
} from "~/components/subscriptions/calendar-connection";
import { ChargeAgenda } from "~/components/subscriptions/charge-agenda";
import { ChargeCalendar } from "~/components/subscriptions/charge-calendar";
import { ForecastPanel } from "~/components/subscriptions/forecast-panel";
import type { SubscriptionDraft } from "~/components/subscriptions/subscription-form";
import { SubscriptionList } from "~/components/subscriptions/subscription-list";
import { useSubscriptionDialogs } from "~/components/subscriptions/use-subscription-dialogs";
import { Button } from "~/components/ui/button";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import { useCreateParam } from "~/hooks/use-create-param";
import { useToday } from "~/hooks/use-today";
import { withToasts } from "~/lib/api-errors";
import type { Subscription } from "~/lib/api-types";
import { type CivilDate, isCivilDate } from "~/lib/civil-date";
import { buildChargeMonths } from "~/lib/subscriptions";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";

type Status = Subscription["status"];

const STATUS_DONE: Record<Status, string> = {
  ACTIVE: "está activa",
  PAUSED: "quedó en pausa",
  CANCELED: "quedó cancelada",
};

/** Con qué empezar cuando no hay ninguna. */
const COMMON = [
  "Renta",
  "Internet",
  "Celular",
  "Música",
  "Películas",
  "Seguro",
];

export function Subscriptions() {
  const { data, isError, refetch } = api.useRecurring.getAll.useQuery();
  const calendar = api.useCalendar.getStatus.useQuery();
  const status = calendar.data?.result ?? null;

  const dialogs = useSubscriptionDialogs(
    !status?.isConfigured
      ? "off"
      : status.connection && !status.connection.needsReconnect
        ? "connected"
        : "disconnected",
  );
  const { openCreate } = dialogs;

  useCreateParam((params) => openCreate(draftFrom(params)));
  useCalendarResult();

  const setStatus = api.useRecurring.setStatus.useMutation();
  const changeStatus = (
    { id, name, status: previous }: Subscription,
    next: Status,
  ) =>
    setStatus.mutate(
      { id, status: next },
      withToasts({
        success: `${name} ${STATUS_DONE[next]}`,
        error: "No se pudo cambiar la suscripción",
        undo: () =>
          setStatus.mutate(
            { id, status: previous },
            withToasts({ error: "No se pudo deshacer el cambio" }),
          ),
      }),
    );

  return (
    <>
      <SubscriptionsView
        subscriptions={data?.result ?? null}
        calendar={status}
        hasFailed={isError || (data !== undefined && !data.result)}
        onRetry={() => void refetch()}
        onCreate={openCreate}
        onEdit={dialogs.openEdit}
        onDelete={dialogs.requestDelete}
        onStatusChange={changeStatus}
      />
      {dialogs.dialogs}
    </>
  );
}

/** Misma pantalla sin datos: se ve mientras el servidor trae la lista. */
export function SubscriptionsSkeleton() {
  return <SubscriptionsView subscriptions={null} calendar={null} />;
}

const nothing = () => undefined;

function SubscriptionsView({
  subscriptions,
  calendar,
  hasFailed = false,
  onRetry,
  onCreate = nothing,
  onEdit = nothing,
  onDelete = nothing,
  onStatusChange = nothing,
}: {
  subscriptions: Subscription[] | null;
  calendar: CalendarStatus | null;
  hasFailed?: boolean;
  onRetry?: () => void;
  onCreate?: (draft?: SubscriptionDraft) => void;
  onEdit?: (subscription: Subscription) => void;
  onDelete?: (subscription: Subscription) => void;
  onStatusChange?: (subscription: Subscription, status: Status) => void;
}) {
  const { timeZone } = useAppSettings();
  const { canWrite } = useWorkspace();
  const today = useToday(timeZone);

  const [monthIndex, setMonthIndex] = useState(0);
  const [day, setDay] = useState<CivilDate | null>(null);
  const openMonth = (index: number) => {
    setMonthIndex(index);
    setDay(null);
  };

  const months = useMemo(
    () => buildChargeMonths(subscriptions ?? [], today),
    [subscriptions, today],
  );

  return (
    <Page
      title="Suscripciones"
      action={{ label: "Nueva suscripción", onSelect: () => onCreate() }}
      className="gap-4"
    >
      {hasFailed && onRetry ? (
        <div className="surface">
          <ErrorState onRetry={onRetry} />
        </div>
      ) : subscriptions?.length === 0 ? (
        <div className="surface flex flex-1 flex-col">
          <EmptyState
            icon={Repeat2}
            title={
              canWrite ? "Agrega lo que pagas cada mes" : "Sin suscripciones"
            }
            description={
              canWrite
                ? "Se registra solo como gasto el día que toca, y verás venir cada cobro antes de que llegue."
                : "Este espacio no tiene cobros recurrentes."
            }
            action={
              canWrite ? (
                <>
                  <div className="flex max-w-sm flex-wrap justify-center gap-2 pt-2">
                    {COMMON.map((name) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => onCreate({ name })}
                        className={cn(CHIP_CLASS, "hover:bg-accent/50")}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-2"
                    onClick={() => onCreate()}
                  >
                    <Plus />
                    Otra suscripción
                  </Button>
                </>
              ) : null
            }
          />
        </div>
      ) : (
        <>
          <ForecastPanel
            subscriptions={subscriptions}
            months={months}
            selected={monthIndex}
            onSelect={openMonth}
            today={today}
          />

          <div className="surface overflow-clip">
            <div className="grid @4xl:grid-cols-[minmax(0,1fr)_20rem]">
              <ChargeCalendar
                months={months}
                index={monthIndex}
                onIndexChange={openMonth}
                today={today}
                day={day}
                onDayChange={setDay}
              />
              <ChargeAgenda
                month={subscriptions ? (months[monthIndex] ?? null) : null}
                day={day}
                onDayClear={() => setDay(null)}
                today={today}
                onOpen={canWrite ? onEdit : undefined}
              />
            </div>
            {calendar?.isConfigured ? (
              <CalendarConnection
                status={calendar}
                subscriptions={subscriptions ?? []}
              />
            ) : null}
          </div>

          <SubscriptionList
            subscriptions={subscriptions}
            today={today}
            hasReminders={calendar?.isConfigured ?? false}
            onEdit={onEdit}
            onDelete={onDelete}
            onStatusChange={onStatusChange}
          />
        </>
      )}
    </Page>
  );
}

/** Lo que trae "Volver recurrente" desde un gasto. */
function draftFrom(params: URLSearchParams): SubscriptionDraft {
  const amount = Number(params.get("monto"));
  const on = params.get("dia") ?? "";

  return {
    name: params.get("nombre")?.slice(0, 60) ?? undefined,
    amount: amount > 0 ? amount : undefined,
    categoryId: params.get("categoria") ?? undefined,
    on: isCivilDate(on) ? on : undefined,
  };
}

const CALENDAR_RESULTS: Record<string, () => void> = {
  conectado: () =>
    toast.success("Google Calendar conectado", { id: "calendario" }),
  cancelado: () => toast("No se conectó el calendario", { id: "calendario" }),
  permiso: () =>
    toast.error("Faltó aceptar el permiso del calendario", {
      id: "calendario",
      description: "Vuelve a conectar y deja marcada la casilla de Google.",
    }),
  "sin-configurar": () =>
    toast.error("Google Calendar no está disponible", { id: "calendario" }),
  error: () =>
    toast.error("No se pudo conectar el calendario", {
      id: "calendario",
      description: "Vuelve a intentarlo en un momento.",
    }),
};

/** Google regresa a esta página con el resultado en la dirección. */
function useCalendarResult() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get("calendario");
    if (!result) return;

    CALENDAR_RESULTS[result]?.();
    params.delete("calendario");
    const rest = params.toString();
    window.history.replaceState(null, "", rest ? `?${rest}` : "?");
  }, []);
}
