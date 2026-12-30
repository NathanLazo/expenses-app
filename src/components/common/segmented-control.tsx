"use client";

import * as RadioGroup from "@radix-ui/react-radio-group";

import { cn } from "~/lib/utils";

type Option<T extends string> = { value: T; label: React.ReactNode };

type SegmentedControlProps<T extends string> = {
  /** Qué se está eligiendo, para lectores de pantalla. */
  label: string;
  options: readonly Option<T>[];
  value: T;
  onValueChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
};

/** Elige una de pocas opciones. Los segmentos miden lo mismo, así que el fondo
 *  se desliza sólo con `transform`. */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onValueChange,
  disabled,
  className,
}: SegmentedControlProps<T>) {
  const index = options.findIndex((option) => option.value === value);

  return (
    <RadioGroup.Root
      aria-label={label}
      orientation="horizontal"
      value={value}
      onValueChange={(next) => onValueChange(next as T)}
      disabled={disabled}
      className={cn(
        "bg-muted relative inline-grid h-8 auto-cols-fr grid-flow-col rounded-md p-0.5",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "bg-card absolute inset-y-0.5 left-0.5 rounded-sm border transition-transform duration-200 ease-out motion-reduce:transition-none",
          index < 0 && "invisible",
        )}
        style={{
          width: `calc((100% - 0.25rem) / ${options.length})`,
          transform: `translateX(${Math.max(index, 0) * 100}%)`,
        }}
      />
      {options.map((option) => (
        <RadioGroup.Item
          key={option.value}
          value={option.value}
          className="text-ui text-muted-foreground data-[state=checked]:text-foreground hover:text-foreground focus-visible:ring-ring/50 relative flex items-center justify-center gap-1.5 rounded-sm px-3 font-medium whitespace-nowrap transition-colors duration-150 outline-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-2"
        >
          {option.label}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
