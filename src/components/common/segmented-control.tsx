"use client";

import * as RadioGroup from "@radix-ui/react-radio-group";
import Link from "next/link";

import { cn } from "~/lib/utils";

const TRACK_CLASS =
  "bg-muted relative inline-grid h-8 auto-cols-fr grid-flow-col rounded-md p-0.5";

const SEGMENT_CLASS =
  "text-ui text-muted-foreground data-[state=checked]:text-foreground aria-[current=page]:text-foreground hover:text-foreground focus-visible:ring-ring/50 relative flex items-center justify-center gap-1.5 rounded-sm px-3 font-medium whitespace-nowrap transition-colors duration-150 outline-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-2";

/** Los segmentos miden lo mismo, así que el fondo se desliza sólo con
 *  `transform`. */
function Thumb({ index, count }: { index: number; count: number }) {
  return (
    <span
      aria-hidden
      className={cn(
        "bg-card absolute inset-y-0.5 left-0.5 rounded-sm border transition-transform duration-200 ease-out motion-reduce:transition-none",
        index < 0 && "invisible",
      )}
      style={{
        width: `calc((100% - 0.25rem) / ${count})`,
        transform: `translateX(${Math.max(index, 0) * 100}%)`,
      }}
    />
  );
}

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

/** Elige una de pocas opciones. */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onValueChange,
  disabled,
  className,
}: SegmentedControlProps<T>) {
  return (
    <RadioGroup.Root
      aria-label={label}
      orientation="horizontal"
      value={value}
      onValueChange={(next) => onValueChange(next as T)}
      disabled={disabled}
      className={cn(TRACK_CLASS, className)}
    >
      <Thumb
        index={options.findIndex((option) => option.value === value)}
        count={options.length}
      />
      {options.map((option) => (
        <RadioGroup.Item
          key={option.value}
          value={option.value}
          className={SEGMENT_CLASS}
        >
          {option.label}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}

/** El mismo control para pasar entre páginas hermanas: son enlaces. */
export function SegmentedNav({
  label,
  items,
  current,
  className,
}: {
  label: string;
  items: readonly { href: string; label: React.ReactNode }[];
  current: string;
  className?: string;
}) {
  return (
    <nav aria-label={label} className={cn(TRACK_CLASS, className)}>
      <Thumb
        index={items.findIndex(({ href }) => href === current)}
        count={items.length}
      />
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          prefetch
          aria-current={item.href === current ? "page" : undefined}
          className={SEGMENT_CLASS}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
