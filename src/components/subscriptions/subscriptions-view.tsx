"use client";

import { Plus, Repeat2 } from "lucide-react";
import { useMemo, useState } from "react";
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
import { useSubscriptionDialog } from "~/components/subscriptions/subscription-dialog-provider";
import { SubscriptionList } from "~/components/subscriptions/subscription-list";
import { Button } from "~/components/ui/button";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import { useToday } from "~/hooks/use-today";
import { useUrlParam } from "~/hooks/use-url-param";
import { withToasts } from "~/lib/api-errors";
import type { Subscription } from "~/lib/api-types";
import type { CivilDate } from "~/lib/civil-date";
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

  // Google regresa a esta página con el resultado en la dirección.
  useUrlParam("calendario", (result) => CALENDAR_RESULTS[result]?.());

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
    <SubscriptionsView
      subscriptions={data?.result ?? null}
      calendar={calendar.data?.result ?? null}
      hasFailed={isError || (data !== undefined && !data.result)}
      onRetry={() => void refetch()}
      onStatusChange={changeStatus}
    />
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
  onStatusChange = nothing,
}: {
  subscriptions: Subscription[] | null;
  calendar: CalendarStatus | null;
  hasFailed?: boolean;
  onRetry?: () => void;
  onStatusChange?: (subscription: Subscription, status: Status) => void;
}) {
  const { openCreate, openEdit, requestDelete } = useSubscriptionDialog();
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
      action={{ label: "Nueva suscripción", onSelect: () => openCreate() }}
      className="gap-4"
    >
      {hasFailed && onRetry ? (
        <div className="surface">
          <ErrorState onRetry={onRetry} />
        </div>
      ) : subscriptions?.length === 0 ? (
        <div className="surface">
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
                  <div className="flex max-w-lg flex-wrap justify-center gap-2 pt-2">
                    {COMMON.map((name) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => openCreate({ name })}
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
                    onClick={() => openCreate()}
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
                onOpen={canWrite ? openEdit : undefined}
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
            onEdit={openEdit}
            onDelete={requestDelete}
            onStatusChange={onStatusChange}
          />
        </>
      )}
    </Page>
  );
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
