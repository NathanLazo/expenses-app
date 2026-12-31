"use client";

import { CalendarCheck, Check, X } from "lucide-react";
import { useState } from "react";

import { CategoryIcon } from "~/components/common/category-icon";
import { EmptyState } from "~/components/common/empty-state";
import { RowsSkeleton } from "~/components/common/list-row";
import { Button } from "~/components/ui/button";
import { useAppSettings } from "~/hooks/use-app-settings";
import type { Subscription } from "~/lib/api-types";
import type { CivilDate } from "~/lib/civil-date";
import { formatDayLabel } from "~/lib/format";
import { type Charge, type ChargeMonth, sumOf } from "~/lib/subscriptions";
import { capitalize } from "~/lib/text";
import { cn } from "~/lib/utils";

/** En una sola columna la lista empuja todo lo demás hacia abajo: se ven los
 *  primeros y el resto espera detrás de un botón. */
const NARROW_ROWS = 4;

type ChargeAgendaProps = {
  /** `null` mientras cargan. */
  month: ChargeMonth | null;
  day: CivilDate | null;
  onDayClear: () => void;
  today: CivilDate;
  /** Sin permiso para escribir, las filas sólo se leen. */
  onOpen?: (subscription: Subscription) => void;
};

/** Los cobros del mes abierto en el calendario, o los del día elegido. */
export function ChargeAgenda({
  month,
  day,
  onDayClear,
  today,
  onOpen,
}: ChargeAgendaProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const charges = (month?.charges ?? []).filter(({ on }) => !day || on === day);
  const groups = [
    { label: "Por cobrar", rows: charges.filter((row) => !row.isCharged) },
    { label: "Cobrado", rows: charges.filter((row) => row.isCharged) },
  ].filter(({ rows }) => rows.length > 0);

  const canExpand = !day && charges.length > NARROW_ROWS;

  return (
    <section
      aria-label={day ? "Cobros del día" : "Cobros del mes"}
      className="flex min-w-0 flex-col border-t @4xl:border-t-0 @4xl:border-l"
    >
      <header className="flex min-h-12 items-center gap-2 pr-2 pl-4">
        <h3 className="text-title truncate font-medium">
          {day ? capitalize(formatDayLabel(day, today)) : "Todo el mes"}
        </h3>
        {day ? (
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground ml-auto size-8 pointer-coarse:size-10"
            aria-label="Ver todo el mes"
            onClick={onDayClear}
          >
            <X />
          </Button>
        ) : null}
      </header>

      {!month ? (
        <div className="border-t">
          <RowsSkeleton rows={6} />
        </div>
      ) : groups.length > 0 ? (
        groups.map(({ label, rows }, index) => (
          <ChargeGroup
            key={label}
            label={label}
            charges={rows}
            today={today}
            onOpen={onOpen}
            visibleRows={
              isExpanded || !canExpand
                ? Infinity
                : // El segundo grupo sólo ocupa lo que el primero dejó libre.
                  Math.max(
                    NARROW_ROWS -
                      (index > 0 ? (groups[0]?.rows.length ?? 0) : 0),
                    0,
                  )
            }
          />
        ))
      ) : (
        <EmptyState
          icon={CalendarCheck}
          title="Sin cobros"
          description="Nada por pagar en este mes."
          className="border-t"
        />
      )}

      {canExpand ? (
        <Button
          variant="ghost"
          className="text-muted-foreground h-11 w-full rounded-none border-t font-normal @4xl:hidden"
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded(!isExpanded)}
        >
          {isExpanded ? "Ver menos" : `Ver los ${charges.length} cobros`}
        </Button>
      ) : null}
    </section>
  );
}

function ChargeGroup({
  label,
  charges,
  visibleRows,
  today,
  onOpen,
}: {
  label: string;
  charges: Charge[];
  /** Cuántas filas se ven en una columna angosta. */
  visibleRows: number;
  today: CivilDate;
  onOpen?: (subscription: Subscription) => void;
}) {
  const { formatAmount } = useAppSettings();

  return (
    <section aria-label={label}>
      <header className="bg-muted/50 text-muted-foreground flex h-9 items-center justify-between gap-3 border-y px-4 text-xs">
        <h4 className="font-medium">{label}</h4>
        <span className="tabular-nums">{formatAmount(sumOf(charges))}</span>
      </header>
      <ul className="divide-y">
        {charges.map((charge, index) => (
          <ChargeRow
            key={`${charge.subscription.id}-${charge.on}`}
            charge={charge}
            today={today}
            onOpen={onOpen}
            className={cn(index >= visibleRows && "hidden @4xl:flex")}
          />
        ))}
      </ul>
    </section>
  );
}

function ChargeRow({
  charge: { subscription, on, amount, isCharged },
  today,
  onOpen,
  className,
}: {
  charge: Charge;
  today: CivilDate;
  onOpen?: (subscription: Subscription) => void;
  className?: string;
}) {
  const { formatAmount } = useAppSettings();

  return (
    <li
      className={cn(
        "pointer-fine:has-[[data-row]:hover]:bg-accent/40 has-[[data-row]:active]:bg-accent/70 relative flex min-h-14 items-center gap-3 px-4 py-2 transition-colors duration-150",
        className,
      )}
    >
      <CategoryIcon
        icon={subscription.category.icon}
        color={subscription.category.color}
        size="sm"
        className={cn(isCharged && "opacity-60")}
      />
      <div className="min-w-0 flex-1">
        {onOpen ? (
          <button
            type="button"
            data-row
            onClick={() => onOpen(subscription)}
            className="text-ui focus-visible:after:ring-ring/50 block max-w-full truncate text-left font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-[3px] focus-visible:after:ring-inset"
          >
            <span className="sr-only">Editar </span>
            {subscription.name}
          </button>
        ) : (
          <p className="text-ui truncate font-medium">{subscription.name}</p>
        )}
        <p className="text-muted-foreground flex items-center gap-1 text-xs">
          {isCharged ? <Check aria-hidden className="size-3 shrink-0" /> : null}
          <span className="truncate">
            {capitalize(formatDayLabel(on, today, { isShort: true }))}
          </span>
        </p>
      </div>
      <span
        className={cn(
          "text-ui shrink-0 font-medium tabular-nums",
          isCharged && "text-muted-foreground",
        )}
      >
        {formatAmount(amount)}
      </span>
    </li>
  );
}
