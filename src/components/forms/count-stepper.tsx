"use client";

import { Minus, Plus } from "lucide-react";

const STEP_CLASS =
  "text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring/50 flex h-full w-9 items-center justify-center rounded-[4px] transition-colors duration-150 outline-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-40";

/** Número pequeño que se ajusta con dos botones. */
export function CountStepper({
  label,
  value,
  onValueChange,
  min = 1,
  max,
}: {
  label: string;
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max: number;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex h-9 shrink-0 items-center rounded-md border"
    >
      <button
        type="button"
        aria-label="Uno menos"
        disabled={value <= min}
        onClick={() => onValueChange(value - 1)}
        className={STEP_CLASS}
      >
        <Minus className="size-4" />
      </button>
      <span
        aria-live="polite"
        className="min-w-6 text-center text-sm font-medium tabular-nums"
      >
        {value}
      </span>
      <button
        type="button"
        aria-label="Uno más"
        disabled={value >= max}
        onClick={() => onValueChange(value + 1)}
        className={STEP_CLASS}
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}
