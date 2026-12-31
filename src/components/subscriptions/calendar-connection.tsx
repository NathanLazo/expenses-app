"use client";

import { TriangleAlert } from "lucide-react";
import { useState } from "react";

import { ConfirmDialog } from "~/components/common/confirm-dialog";
import { GoogleMark } from "~/components/common/google-mark";
import { Button } from "~/components/ui/button";
import { withToasts } from "~/lib/api-errors";
import type { Subscription } from "~/lib/api-types";
import { leaveTo } from "~/lib/leave";
import { deviceTimeZone } from "~/lib/time-zone";
import { api, type RouterOutputs } from "~/trpc/react";

export type CalendarStatus = NonNullable<
  RouterOutputs["useCalendar"]["getStatus"]["result"]
>;

/** Sale de la app hacia la pantalla de permisos de Google. Los avisos se fijan
 *  en la zona del dispositivo, que es donde van a sonar. */
const connect = () =>
  leaveTo(`/api/calendar/connect?tz=${encodeURIComponent(deviceTimeZone())}`);

const countOf = (count: number, one: string, many: string) =>
  count === 1 ? `1 ${one}` : `${count} ${many}`;

/**
 * Conexión de Google Calendar de quien mira. Es personal: cada miembro conecta
 * el suyo y elige sus avisos.
 */
export function CalendarConnection({
  status,
  subscriptions,
}: {
  status: CalendarStatus;
  subscriptions: Subscription[];
}) {
  const [isConfirming, setIsConfirming] = useState(false);

  const retry = api.useCalendar.retry.useMutation(
    withToasts({
      error: "No se pudo sincronizar con Google Calendar",
      success: "Avisos sincronizados",
    }),
  );
  const disconnect = api.useCalendar.disconnect.useMutation(
    withToasts({
      error: "No se pudo desconectar el calendario",
      success: "Google Calendar desconectado",
      onDone: () => setIsConfirming(false),
    }),
  );

  const { connection } = status;
  const reminders = subscriptions.flatMap(({ reminder, status: state }) =>
    reminder && state === "ACTIVE" ? [reminder] : [],
  );
  const failed = reminders.filter(
    ({ syncStatus }) => syncStatus === "FAILED",
  ).length;

  const view = !connection
    ? {
        title: "Avisos en Google Calendar",
        description:
          reminders.length > 0
            ? `${countOf(reminders.length, "aviso espera", "avisos esperan")} a que conectes tu calendario.`
            : "Te avisa antes de cada cobro. La app crea su propio calendario y no puede ver los demás.",
      }
    : connection.needsReconnect
      ? {
          title: "Google pide volver a conectar",
          description: `Los avisos de ${connection.googleEmail} están en pausa hasta entonces.`,
          isWarning: true,
        }
      : failed > 0
        ? {
            title: countOf(failed, "aviso no llegó", "avisos no llegaron"),
            description: `Google no respondió al guardarlo en ${connection.googleEmail}.`,
            isWarning: true,
          }
        : {
            title: "Google Calendar conectado",
            description: `${connection.googleEmail}, ${
              reminders.length > 0
                ? countOf(
                    reminders.length,
                    "suscripción con aviso",
                    "suscripciones con aviso",
                  )
                : "todavía sin avisos"
            }`,
          };

  return (
    <section
      aria-label="Google Calendar"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t px-4 py-3"
    >
      {view.isWarning ? (
        <TriangleAlert aria-hidden className="text-destructive size-4" />
      ) : (
        <GoogleMark className="size-4 shrink-0" />
      )}
      <div className="min-w-0 flex-1 basis-56">
        <p className="text-ui font-medium">{view.title}</p>
        <p className="text-muted-foreground text-xs text-pretty">
          {view.description}
        </p>
      </div>

      <div className="flex items-center gap-1">
        {connection ? (
          <Button
            size="sm"
            variant="ghost"
            className="text-muted-foreground font-normal"
            onClick={() => setIsConfirming(true)}
          >
            Desconectar
          </Button>
        ) : null}
        {!connection || connection.needsReconnect ? (
          <Button size="sm" variant="outline" onClick={connect}>
            {connection ? "Volver a conectar" : "Conectar"}
          </Button>
        ) : failed > 0 ? (
          <Button
            size="sm"
            variant="outline"
            disabled={retry.isPending}
            onClick={() => retry.mutate()}
          >
            Reintentar
          </Button>
        ) : null}
      </div>

      <ConfirmDialog
        open={isConfirming}
        onOpenChange={setIsConfirming}
        title="¿Desconectar Google Calendar?"
        description="Se borra el calendario que creó la app y se retira el permiso. Tus preferencias de aviso se guardan por si vuelves a conectarlo."
        confirmLabel="Desconectar"
        destructive
        isPending={disconnect.isPending}
        onConfirm={() => disconnect.mutate()}
      />
    </section>
  );
}
