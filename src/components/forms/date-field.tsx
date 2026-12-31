"use client";

import { es } from "date-fns/locale";
import { CalendarDays } from "lucide-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import { Calendar } from "~/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "~/components/ui/popover";
import { useAppSettings } from "~/hooks/use-app-settings";
import { useToday } from "~/hooks/use-today";
import {
  addCivilDays,
  type CivilDate,
  civilToLocal,
  localToCivil,
} from "~/lib/civil-date";
import { formatDayLabel, formatDayOfMonth } from "~/lib/format";
import { cn } from "~/lib/utils";

type DateFieldProps = {
  id?: string;
  value: CivilDate;
  onValueChange: (day: CivilDate) => void;
  min?: CivilDate;
  max?: CivilDate;
  disabled?: boolean;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

/** Elige un día. Trabaja con fechas de calendario en la zona del espacio, no con
 *  la medianoche del navegador. */
export function DateField({
  value,
  onValueChange,
  min,
  max,
  disabled,
  ...props
}: DateFieldProps) {
  const { timeZone } = useAppSettings();
  const today = useToday(timeZone);
  const [open, setOpen] = useState(false);

  const pick = (day: CivilDate) => {
    onValueChange(day);
    setOpen(false);
  };
  const isAllowed = (day: CivilDate) =>
    (!min || day >= min) && (!max || day <= max);

  const near = [-1, 0, 1].map((days) => addCivilDays(today, days));
  const shortcuts = near.filter(isAllowed);
  const label = formatDayLabel(value, today);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          className="w-full min-w-0 justify-start font-normal"
          {...props}
        >
          <CalendarDays className="text-muted-foreground" />
          <span className="truncate first-letter:uppercase">
            {near.includes(value)
              ? `${label}, ${formatDayOfMonth(value)}`
              : label}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-auto p-0"
        align="start"
        // Con el `initialFocus` del calendario, el diálogo de abajo alcanzaba a
        // recuperar el foco: aquí la capa ya manda.
        onOpenAutoFocus={(event) => {
          const day = (
            event.currentTarget as HTMLElement
          ).querySelector<HTMLElement>("[name=day][tabindex='0']");
          if (!day) return;
          event.preventDefault();
          day.focus();
        }}
      >
        <Calendar
          mode="single"
          selected={civilToLocal(value)}
          defaultMonth={civilToLocal(value)}
          onSelect={(date) => date && pick(localToCivil(date))}
          disabled={(date) => !isAllowed(localToCivil(date))}
          locale={es}
          labels={{
            labelPrevious: () => "Mes anterior",
            labelNext: () => "Mes siguiente",
          }}
        />
        {shortcuts.length > 0 ? (
          <div className="flex gap-1 border-t p-2">
            {shortcuts.map((day) => (
              <Button
                key={day}
                type="button"
                variant="ghost"
                size="sm"
                className={cn("flex-1", day === value && "bg-accent")}
                onClick={() => pick(day)}
              >
                {formatDayLabel(day, today)}
              </Button>
            ))}
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
