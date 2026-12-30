"use client";

import NumberFlow from "@number-flow/react";

import { useAppSettings } from "~/hooks/use-app-settings";
import { localeFor } from "~/lib/format";
import { cn } from "~/lib/utils";

/** Cifra que rueda al cambiar. Sólo para valores que se mueven frente a la
 *  persona; en filas y tablas basta `formatAmount`. */
export function RollingMoney({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  const { currency } = useAppSettings();

  return (
    <NumberFlow
      value={value}
      locales={localeFor(currency)}
      format={{ style: "currency", currency }}
      transformTiming={{
        duration: 450,
        easing: "cubic-bezier(0.23, 1, 0.32, 1)",
      }}
      opacityTiming={{ duration: 200, easing: "ease-out" }}
      className={cn("[--number-flow-mask-height:0.15em]", className)}
    />
  );
}

/**
 * Importe con los centavos en segundo plano: en una cifra grande lo que se lee
 * son los enteros.
 */
export function MoneyFigure({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  return (
    <RollingMoney
      value={value}
      className={cn(
        "[&::part(decimal)]:text-muted-foreground [&::part(fraction)]:text-muted-foreground",
        className,
      )}
    />
  );
}
