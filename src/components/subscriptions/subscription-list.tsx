"use client";

import {
  Ban,
  Bell,
  BellRing,
  CirclePause,
  CirclePlay,
  MoreVertical,
  Pencil,
  Repeat2,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { useState } from "react";

import { CategoryIcon } from "~/components/common/category-icon";
import { EmptyState } from "~/components/common/empty-state";
import { SegmentedControl } from "~/components/common/segmented-control";
import { RowsSkeleton } from "~/components/expenses/expense-list";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import type { Subscription } from "~/lib/api-types";
import type { CivilDate } from "~/lib/civil-date";
import { formatDayLabel } from "~/lib/format";
import { roundToCents } from "~/lib/income";
import { recurrenceLabel } from "~/lib/recurring";
import { reminderLabel } from "~/lib/subscriptions";
import { capitalize } from "~/lib/text";
import { cn } from "~/lib/utils";

type Status = Subscription["status"];
type Order = "fecha" | "costo";

const TABS: { status: Status; label: string }[] = [
  { status: "ACTIVE", label: "Activas" },
  { status: "PAUSED", label: "Pausadas" },
  { status: "CANCELED", label: "Canceladas" },
];

const ORDERS = [
  { value: "fecha", label: "Próximo cobro" },
  { value: "costo", label: "Costo" },
] as const;

/** Las columnas de una fila cuando caben: nombre, frecuencia, próximo cobro,
 *  aviso, monto y acciones. */
const GRID_CLASS = "@3xl:grid-cols-[minmax(0,1fr)_8rem_9rem_10rem_8.5rem_2rem]";

type SubscriptionListProps = {
  /** `null` mientras cargan. */
  subscriptions: Subscription[] | null;
  today: CivilDate;
  hasReminders: boolean;
  onEdit: (subscription: Subscription) => void;
  onStatusChange: (subscription: Subscription, status: Status) => void;
  onDelete: (subscription: Subscription) => void;
};

export function SubscriptionList({
  subscriptions,
  today,
  hasReminders,
  ...actions
}: SubscriptionListProps) {
  const { formatAmount } = useAppSettings();
  const [tab, setTab] = useState<Status>("ACTIVE");
  const [order, setOrder] = useState<Order>("fecha");

  const all = subscriptions ?? [];
  const countOf = (status: Status) =>
    all.filter((subscription) => subscription.status === status).length;
  const tabs = TABS.filter(
    ({ status }) => status === "ACTIVE" || countOf(status) > 0,
  );
  // Al reactivar la última de una pestaña, esa pestaña deja de existir.
  const current = tabs.some(({ status }) => status === tab) ? tab : "ACTIVE";

  const rows = all
    .filter(({ status }) => status === current)
    .sort((a, b) =>
      order === "costo" || current !== "ACTIVE"
        ? b.yearlyAmount - a.yearlyAmount
        : a.nextOn.localeCompare(b.nextOn),
    );
  const saved = roundToCents(
    rows.reduce((total, { yearlyAmount }) => total + yearlyAmount, 0),
  );

  return (
    <section aria-label="Suscripciones" className="surface flex flex-col">
      <div className="flex min-h-12 items-center gap-2 px-2">
        {tabs.length > 1 ? (
          <SegmentedControl
            label="Qué suscripciones ver"
            options={tabs.map(({ status, label }) => ({
              value: status,
              label: (
                <>
                  {label}
                  <span className="text-muted-foreground font-normal tabular-nums">
                    {countOf(status)}
                  </span>
                </>
              ),
            }))}
            value={current}
            onValueChange={setTab}
            className="max-@md:flex-1"
          />
        ) : (
          <h2 className="text-title px-2 font-medium">Activas</h2>
        )}
        {current === "ACTIVE" && rows.length > 1 ? (
          <SegmentedControl
            label="Ordenar por"
            options={ORDERS}
            value={order}
            onValueChange={setOrder}
            className="ml-auto hidden @2xl:inline-grid"
          />
        ) : null}
      </div>

      {!subscriptions ? (
        <div className="border-t">
          <RowsSkeleton rows={6} />
        </div>
      ) : rows.length > 0 ? (
        <ul className="divide-y border-t">
          {rows.map((subscription) => (
            <SubscriptionRow
              key={subscription.id}
              subscription={subscription}
              today={today}
              hasReminders={hasReminders}
              {...actions}
            />
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={Repeat2}
          title="Ninguna activa"
          description="Reactiva una de las otras pestañas o agrega la que empezaste a pagar."
          className="border-t"
        />
      )}

      {current !== "ACTIVE" && rows.length > 0 ? (
        <footer className="text-muted-foreground text-ui flex min-h-11 items-center border-t px-4 tabular-nums">
          {`${formatAmount(saved)} menos al año ${
            current === "PAUSED"
              ? "mientras sigan en pausa"
              : "desde que las cancelaste"
          }`}
        </footer>
      ) : null}
    </section>
  );
}

function SubscriptionRow({
  subscription,
  today,
  hasReminders,
  onEdit,
  onStatusChange,
  onDelete,
}: Omit<SubscriptionListProps, "subscriptions"> & {
  subscription: Subscription;
}) {
  const { formatAmount } = useAppSettings();
  const { canWrite } = useWorkspace();
  const { name, category, amount, unit, every, status, nextOn } = subscription;

  const isActive = status === "ACTIVE";
  const frequency = recurrenceLabel(subscription);
  const next = isActive
    ? capitalize(formatDayLabel(nextOn, today, { isShort: true }))
    : null;
  const isMonthly = unit === "MONTH" && every === 1;

  return (
    <li
      className={cn(
        "has-[[data-row]:hover]:bg-accent/40 has-[[data-row]:active]:bg-accent/70 relative grid min-h-14 grid-cols-[minmax(0,1fr)_auto_2rem] items-center gap-x-3 px-4 py-2 transition-colors duration-150",
        GRID_CLASS,
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <CategoryIcon icon={category.icon} color={category.color} size="sm" />
        <div className="min-w-0">
          {canWrite ? (
            <button
              type="button"
              data-row
              onClick={() => onEdit(subscription)}
              className="text-ui focus-visible:after:ring-ring/50 block max-w-full truncate text-left font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-[3px] focus-visible:after:ring-inset"
            >
              <span className="sr-only">Editar </span>
              {name}
            </button>
          ) : (
            <p className="text-ui truncate font-medium">{name}</p>
          )}
          <p className="text-muted-foreground truncate text-xs">
            <span className="hidden @3xl:inline">{category.name}</span>
            <span className="flex items-center gap-1 @3xl:hidden">
              <span className="truncate">
                {next ? `${next}, ${frequency.toLowerCase()}` : frequency}
              </span>
              {hasReminders ? (
                <ReminderMark subscription={subscription} />
              ) : null}
            </span>
          </p>
        </div>
      </div>

      <span className="text-muted-foreground text-ui hidden truncate @3xl:block">
        {frequency}
      </span>
      <span className="text-ui hidden truncate @3xl:block">
        {next ?? <span className="text-muted-foreground">Sin cobros</span>}
      </span>
      <span className="text-ui hidden min-w-0 @3xl:block">
        {hasReminders && isActive ? (
          <Reminder subscription={subscription} />
        ) : null}
      </span>

      <span className="text-right">
        <span className="text-ui block font-medium tabular-nums">
          {formatAmount(amount)}
        </span>
        {isMonthly ? null : (
          <span className="text-muted-foreground block text-xs tabular-nums">
            {formatAmount(subscription.yearlyAmount / 12)} al mes
          </span>
        )}
      </span>

      {canWrite ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="text-muted-foreground relative size-8 justify-self-end"
              aria-label={`Acciones de ${name}`}
            >
              <MoreVertical className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onEdit(subscription)}>
              <Pencil />
              Editar
            </DropdownMenuItem>
            {isActive ? (
              <>
                <DropdownMenuItem
                  onSelect={() => onStatusChange(subscription, "PAUSED")}
                >
                  <CirclePause />
                  Pausar
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => onStatusChange(subscription, "CANCELED")}
                >
                  <Ban />
                  Marcar cancelada
                </DropdownMenuItem>
              </>
            ) : (
              <DropdownMenuItem
                onSelect={() => onStatusChange(subscription, "ACTIVE")}
              >
                <CirclePlay />
                Reactivar
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => onDelete(subscription)}
            >
              <Trash2 />
              Eliminar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </li>
  );
}

function Reminder({
  subscription: { reminder },
}: {
  subscription: Subscription;
}) {
  if (!reminder) {
    return <span className="text-muted-foreground">Sin aviso</span>;
  }
  if (reminder.syncStatus === "FAILED") {
    return (
      <span className="flex items-center gap-1.5">
        <TriangleAlert
          aria-hidden
          className="text-destructive size-3.5 shrink-0"
        />
        <span className="truncate">No llegó a Google</span>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5">
      {reminder.syncStatus === "SYNCED" ? (
        <BellRing
          aria-hidden
          className="text-muted-foreground size-3.5 shrink-0"
        />
      ) : (
        <Bell aria-hidden className="text-muted-foreground size-3.5 shrink-0" />
      )}
      <span className="truncate">{reminderLabel(reminder.daysBefore)}</span>
    </span>
  );
}

/** En el teléfono sólo cabe si hay aviso o no. */
function ReminderMark({
  subscription: { reminder, status },
}: {
  subscription: Subscription;
}) {
  if (!reminder || status !== "ACTIVE") return null;
  const hasFailed = reminder.syncStatus === "FAILED";
  const Icon = hasFailed ? TriangleAlert : Bell;

  return (
    <>
      <Icon
        aria-hidden
        className={cn("size-3 shrink-0", hasFailed && "text-destructive")}
      />
      <span className="sr-only">
        {hasFailed ? "El aviso no llegó a Google" : "Con aviso"}
      </span>
    </>
  );
}
