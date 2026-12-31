"use client";

import NumberFlow from "@number-flow/react";

import { useAppSettings } from "~/hooks/use-app-settings";
import { localeFor, moneyDigits } from "~/lib/format";
import { cn } from "~/lib/utils";

/** `--ease-out`: el componente anima con WAAPI y no resuelve variables. */
const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";

type MoneyProps = {
  value: number;
  /** Sólo si no es la del espacio, como el precio del plan. */
  currency?: string;
  className?: string;
};

/** Cifra que rueda al cambiar. Sólo para valores que se mueven frente a la
 *  persona; en filas y tablas basta `formatAmount`. */
export function RollingMoney({
  value,
  currency: ownCurrency,
  className,
}: MoneyProps) {
  const settings = useAppSettings();
  const currency = ownCurrency ?? settings.currency;
  // El precio del plan puede venir en una moneda sin decimales.
  const digits = ownCurrency ? undefined : moneyDigits(value, currency);

  return (
    <NumberFlow
      value={value}
      locales={localeFor(currency)}
      format={{
        style: "currency",
        currency,
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }}
      transformTiming={{ duration: 300, easing: EASE_OUT }}
      opacityTiming={{ duration: 200, easing: EASE_OUT }}
      className={cn("[--number-flow-mask-height:0.15em]", className)}
    />
  );
}

/**
 * Importe con los centavos en segundo plano: en una cifra grande lo que se lee
 * son los enteros.
 */
export function MoneyFigure({ className, ...props }: MoneyProps) {
  return (
    <RollingMoney
      {...props}
      className={cn(
        "[&::part(decimal)]:text-muted-foreground [&::part(fraction)]:text-muted-foreground",
        className,
      )}
    />
  );
}
