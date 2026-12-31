"use client";

import { useRef } from "react";

import { useAppSettings } from "~/hooks/use-app-settings";
import { amountToText, cleanAmountText, parseAmount } from "~/lib/amount";
import { localeFor } from "~/lib/format";
import { cn } from "~/lib/utils";

type MoneyInputProps = Omit<
  React.ComponentProps<"input">,
  "type" | "value" | "onChange" | "size"
> & {
  value: string;
  onValueChange: (text: string) => void;
  /** Tamaño grande, para el importe que da sentido al formulario. */
  isHero?: boolean;
  /** Botón dentro del campo, a la derecha. */
  action?: React.ReactNode;
};

const symbolOf = (currency: string) =>
  new Intl.NumberFormat(localeFor(currency), { style: "currency", currency })
    .formatToParts(0)
    .find(({ type }) => type === "currency")?.value ?? "$";

/**
 * Importe. Es texto y no `type="number"`: así admite "1,200.50" pegado de un
 * estado de cuenta y la rueda del ratón no lo cambia por accidente.
 */
export function MoneyInput({
  value,
  onValueChange,
  onBlur,
  isHero,
  action,
  placeholder,
  className,
  ...props
}: MoneyInputProps) {
  const { currency } = useAppSettings();
  const input = useRef<HTMLInputElement>(null);
  // Un texto como "Sin límite" no lleva signo de moneda.
  const isWord = placeholder !== undefined && value === "";

  return (
    <div
      onClick={() => input.current?.focus()}
      className={cn(
        "group/money border-input dark:bg-input/30 has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-ring/50 has-aria-invalid:border-destructive has-aria-invalid:ring-destructive/20 dark:has-aria-invalid:ring-destructive/40 flex w-full min-w-0 cursor-text items-center rounded-md border transition-[color,border-color,box-shadow] duration-150 has-[input:disabled]:pointer-events-none has-[input:disabled]:opacity-50 has-[input:focus-visible]:ring-[3px]",
        isHero ? "h-16 gap-2 px-4" : "h-9 gap-1.5 pr-1 pl-3",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "text-muted-foreground select-none",
          isHero
            ? "text-heading font-medium"
            : "text-base md:text-sm pointer-coarse:text-base",
          isWord && "group-not-focus-within/money:invisible",
        )}
      >
        {symbolOf(currency)}
      </span>
      <input
        {...props}
        ref={input}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        maxLength={20}
        placeholder={placeholder ?? amountToText(0, currency)}
        value={value}
        onChange={(event) => onValueChange(cleanAmountText(event.target.value))}
        onBlur={(event) => {
          onValueChange(amountToText(parseAmount(value, currency), currency));
          onBlur?.(event);
        }}
        className={cn(
          "placeholder:text-muted-foreground/70 h-full w-full min-w-0 bg-transparent tabular-nums outline-none",
          isHero
            ? "text-heading font-medium"
            : "text-base md:text-sm pointer-coarse:text-base",
        )}
      />
      {action}
    </div>
  );
}
