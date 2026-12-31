"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState } from "react";

import { usePeriod } from "~/components/providers/period-provider";
import { Button } from "~/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "~/components/ui/popover";
import { useAppSettings } from "~/hooks/use-app-settings";
import { formatLongRange, MONTH_NAMES } from "~/lib/format";
import { cn } from "~/lib/utils";

const FIRST_YEAR = 2000;

/** `‹ Diciembre 2026 ›`. El nombre abre un calendario de meses. */
export function PeriodControl({ className }: { className?: string }) {
  const period = usePeriod();
  const month = MONTH_NAMES[period.month] ?? "";

  return (
    <div className={cn("flex items-center gap-2", className)}>
      {!period.isCurrentPeriod ? (
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground hidden sm:inline-flex"
          onClick={period.goToCurrent}
        >
          Hoy
        </Button>
      ) : null}

      <div
        role="group"
        aria-label="Periodo"
        className="bg-card dark:bg-input/30 flex h-8 items-center rounded-md border"
      >
        <StepButton label="Mes anterior" onClick={period.goToPrevious}>
          <ChevronLeft className="size-4" />
        </StepButton>
        <MonthPicker>
          <span className="sm:hidden">
            {month.slice(0, 3)} {period.year}
          </span>
          <span className="hidden sm:inline">
            {month} {period.year}
          </span>
        </MonthPicker>
        <StepButton
          label="Mes siguiente"
          onClick={period.goToNext}
          disabled={!period.canGoForward}
        >
          <ChevronRight className="size-4" />
        </StepButton>
      </div>
    </div>
  );
}

function StepButton({
  label,
  ...props
}: React.ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring/50 relative flex h-full w-8 items-center justify-center rounded-[4px] transition-colors duration-150 outline-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-40 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-2"
      {...props}
    />
  );
}

function MonthPicker({ children }: { children: React.ReactNode }) {
  const { month, year, startsOn, endsOn, latest, setPeriod, goToCurrent } =
    usePeriod();
  const { cycleStartDay } = useAppSettings();
  const [open, setOpen] = useState(false);
  const [shownYear, setShownYear] = useState(year);
  const grid = useRef<HTMLDivElement>(null);

  const isAvailable = (candidate: number) =>
    shownYear < latest.year ||
    (shownYear === latest.year && candidate <= latest.month);

  const pick = (candidate: number) => {
    setPeriod(candidate, shownYear);
    setOpen(false);
  };

  // Flechas dentro de la rejilla, como en cualquier calendario.
  const moveFocus = (event: React.KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[
      event.key
    ];
    if (!step) return;
    const buttons = [...(grid.current?.querySelectorAll("button") ?? [])];
    const next =
      buttons[buttons.indexOf(event.target as HTMLButtonElement) + step];
    if (!next || next.disabled) return;
    event.preventDefault();
    next.focus();
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setShownYear(year);
        setOpen(next);
      }}
    >
      <PopoverTrigger
        className="text-ui hover:bg-accent focus-visible:ring-ring/50 data-[state=open]:bg-accent h-full rounded-[4px] px-2 font-medium whitespace-nowrap transition-colors duration-150 outline-none focus-visible:ring-[3px] sm:min-w-32"
        aria-label={`Elegir periodo. ${MONTH_NAMES[month]} ${year}`}
      >
        {children}
      </PopoverTrigger>
      <PopoverContent
        align="center"
        className="w-64 p-2"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          grid.current
            ?.querySelector<HTMLButtonElement>("[aria-pressed=true]")
            ?.focus();
        }}
      >
        <div className="flex h-8 items-center justify-between">
          <StepButton
            label="Año anterior"
            onClick={() => setShownYear((value) => value - 1)}
            disabled={shownYear <= FIRST_YEAR}
          >
            <ChevronLeft className="size-4" />
          </StepButton>
          <span className="text-ui font-medium tabular-nums" aria-live="polite">
            {shownYear}
          </span>
          <StepButton
            label="Año siguiente"
            onClick={() => setShownYear((value) => value + 1)}
            disabled={shownYear >= latest.year}
          >
            <ChevronRight className="size-4" />
          </StepButton>
        </div>

        <div
          ref={grid}
          role="group"
          aria-label={`Meses de ${shownYear}`}
          onKeyDown={moveFocus}
          className="mt-1 grid grid-cols-3 gap-1"
        >
          {MONTH_NAMES.map((name, index) => {
            const isSelected = index === month && shownYear === year;
            return (
              <button
                key={name}
                type="button"
                aria-label={`${name} ${shownYear}`}
                aria-pressed={isSelected}
                disabled={!isAvailable(index)}
                onClick={() => pick(index)}
                className={cn(
                  "text-ui focus-visible:ring-ring/50 h-9 rounded-md transition-colors duration-150 outline-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-40",
                  isSelected
                    ? "bg-primary text-primary-foreground font-medium"
                    : "hover:bg-accent",
                )}
              >
                {name.slice(0, 3)}
              </button>
            );
          })}
        </div>

        <div className="mt-2 flex min-h-8 items-center justify-between gap-2 border-t px-1 pt-2">
          <p className="text-muted-foreground text-xs text-pretty">
            {cycleStartDay === 1
              ? "Mes completo"
              : formatLongRange(startsOn, endsOn)}
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="-mr-1 h-7 px-2"
            onClick={() => {
              goToCurrent();
              setOpen(false);
            }}
          >
            Hoy
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
