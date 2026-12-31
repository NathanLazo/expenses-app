"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import { useAppSettings } from "~/hooks/use-app-settings";
import {
  type CivilDate,
  civilDate,
  civilToUtc,
  daysInMonth,
} from "~/lib/civil-date";
import { formatDayLabel, MONTH_NAMES } from "~/lib/format";
import type { Charge, ChargeMonth } from "~/lib/subscriptions";
import { cn } from "~/lib/utils";

const WEEKDAYS = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"] as const;

/** Cobros que caben en un día antes de resumir el resto. */
const MAX_CHIPS = 2;

type ChargeCalendarProps = {
  /** `null` mientras cargan: se ve el mes en curso, vacío. */
  months: ChargeMonth[];
  index: number;
  onIndexChange: (index: number) => void;
  today: CivilDate;
  day: CivilDate | null;
  onDayChange: (day: CivilDate | null) => void;
};

/**
 * Mes con los cobros en su día. En un contenedor angosto cada día muestra sólo
 * los iconos; el detalle se lee en la lista de al lado.
 */
export function ChargeCalendar({
  months,
  index,
  onIndexChange,
  today,
  day,
  onDayChange,
}: ChargeCalendarProps) {
  const shown = months[index];

  // El mes entra desde el lado hacia el que se avanza.
  const [travel, setTravel] = useState({ index, direction: 0 });
  if (travel.index !== index) {
    setTravel({ index, direction: Math.sign(index - travel.index) });
  }

  if (!shown) return null;
  const { year, month, charges } = shown;

  const total = daysInMonth(year, month);
  const lead = (civilToUtc(civilDate(year, month, 1)).getUTCDay() + 6) % 7;
  const trail = (7 - ((lead + total) % 7)) % 7;

  const byDay = new Map<CivilDate, Charge[]>();
  for (const charge of charges) {
    byDay.set(charge.on, [...(byDay.get(charge.on) ?? []), charge]);
  }

  return (
    <div className="@container flex min-w-0 flex-col">
      <header className="flex min-h-12 items-center gap-2 pr-2 pl-4">
        <h2 aria-live="polite" className="text-title truncate font-medium">
          {MONTH_NAMES[month]} {year}
        </h2>
        <div className="ml-auto flex items-center">
          {index > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground font-normal"
              onClick={() => onIndexChange(0)}
            >
              Hoy
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground size-8 pointer-coarse:size-10"
            aria-label="Mes anterior"
            disabled={index === 0}
            onClick={() => onIndexChange(index - 1)}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground size-8 pointer-coarse:size-10"
            aria-label="Mes siguiente"
            disabled={index === months.length - 1}
            onClick={() => onIndexChange(index + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
      </header>

      <div
        aria-hidden
        className="text-muted-foreground grid grid-cols-7 border-b text-xs"
      >
        {WEEKDAYS.map((weekday) => (
          <span
            key={weekday}
            className="py-1.5 text-center @xl:px-2.5 @xl:text-left"
          >
            {weekday}
          </span>
        ))}
      </div>

      <div className="flex min-h-84 flex-1 overflow-clip @xl:min-h-132">
        <ol
          key={index}
          className={cn(
            // Cada celda dibuja su línea derecha y la de abajo; el margen
            // recorta las que caen en el borde del panel.
            "-mr-px -mb-px grid flex-1 auto-rows-fr grid-cols-7",
            // Parte de media opacidad: al pasar varios meses seguidos no
            // parpadea.
            travel.direction !== 0 &&
              "transition-[opacity,translate] duration-200 ease-out starting:opacity-50",
            travel.direction > 0 && "motion-safe:starting:translate-x-2",
            travel.direction < 0 && "motion-safe:starting:-translate-x-2",
          )}
        >
          <Blanks count={lead} />
          {Array.from({ length: total }, (_, offset) => {
            const date = civilDate(year, month, offset + 1);
            return (
              <li key={date} className="min-w-0 border-r border-b">
                <Day
                  date={date}
                  today={today}
                  charges={byDay.get(date) ?? []}
                  isSelected={date === day}
                  onSelect={() => onDayChange(date === day ? null : date)}
                />
              </li>
            );
          })}
          <Blanks count={trail} />
        </ol>
      </div>
    </div>
  );
}

/** Días de otro mes: completan la semana, pero no dicen nada. */
const Blanks = ({ count }: { count: number }) =>
  Array.from({ length: count }, (_, index) => (
    <li key={index} aria-hidden className="bg-muted/40 border-r border-b" />
  ));

function Day({
  date,
  today,
  charges,
  isSelected,
  onSelect,
}: {
  date: CivilDate;
  today: CivilDate;
  charges: Charge[];
  isSelected: boolean;
  onSelect: () => void;
}) {
  const { formatAmount } = useAppSettings();
  const isToday = date === today;

  const number = (
    <span
      className={cn(
        "flex h-5 shrink-0 items-center justify-center rounded-sm px-1 text-xs tabular-nums",
        isToday
          ? "bg-primary text-primary-foreground font-medium"
          : charges.length > 0
            ? "text-foreground font-medium"
            : "text-muted-foreground",
      )}
    >
      {Number(date.slice(8))}
    </span>
  );

  if (charges.length === 0) {
    return (
      <div
        aria-current={isToday ? "date" : undefined}
        className="flex h-full items-start justify-center p-1 @xl:justify-start @xl:p-1.5"
      >
        {number}
      </div>
    );
  }

  const total = charges.reduce((sum, { amount }) => sum + amount, 0);
  const rest = charges.length - MAX_CHIPS;

  return (
    <button
      type="button"
      aria-pressed={isSelected}
      aria-current={isToday ? "date" : undefined}
      aria-label={`${formatDayLabel(date, today)}: ${charges
        .map(({ subscription }) => subscription.name)
        .join(", ")}, ${formatAmount(total)}`}
      onClick={onSelect}
      className={cn(
        "hover:bg-accent/50 focus-visible:ring-ring/50 flex h-full w-full min-w-0 flex-col items-center gap-1 p-1 text-left transition-colors duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-inset @xl:items-start @xl:p-1.5",
        isSelected && "bg-accent hover:bg-accent",
      )}
    >
      {number}
      <span className="flex w-full min-w-0 justify-center gap-0.5 @xl:flex-col @xl:justify-start @xl:gap-1">
        {charges.slice(0, MAX_CHIPS).map(({ subscription, isCharged }) => (
          <span
            key={subscription.id}
            className={cn(
              "flex min-w-0 items-center gap-1 rounded-sm text-xs @xl:h-5 @xl:bg-(--category)/15 @xl:px-1",
              isCharged && "opacity-60",
            )}
            style={
              {
                "--category": subscription.category.color,
              } as React.CSSProperties
            }
          >
            <span aria-hidden>{subscription.category.icon}</span>
            <span className="hidden truncate @xl:inline">
              {subscription.name}
            </span>
          </span>
        ))}
        {rest > 0 ? (
          <span className="text-muted-foreground text-xs @xl:px-1">
            +{rest}
            <span className="hidden @xl:inline"> más</span>
          </span>
        ) : null}
      </span>
    </button>
  );
}
