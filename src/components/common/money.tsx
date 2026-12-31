"use client";

import NumberFlow from "@number-flow/react";

import { useAppSettings } from "~/hooks/use-app-settings";
import { currencyParts, localeFor, moneyDigits } from "~/lib/format";
import { isKeyboardDriven } from "~/lib/input-mode";
import { cn } from "~/lib/utils";

/** `--ease-out`: el componente anima con WAAPI y no resuelve variables. */
const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";

/**
 * Importe con los centavos en segundo plano: en una cifra grande lo que se lee
 * son los enteros.
 */
export function MoneyFigure({ value }: { value: number }) {
  const { currency } = useAppSettings();

  return (
    <span className="tabular-nums">
      {currencyParts(value, currency).map(({ type, value: text }, index) =>
        type === "decimal" || type === "fraction" ? (
          <span key={index} className="text-muted-foreground">
            {text}
          </span>
        ) : (
          text
        ),
      )}
    </span>
  );
}

/**
 * La misma cifra, que rueda al cambiar. Sólo para un cambio que vale la pena ver
 * pasar: el total después de guardar, o el precio al elegir otro plan.
 */
export function RollingMoney({
  value,
  currency: ownCurrency,
  className,
}: {
  value: number;
  /** Sólo si no es la del espacio, como el precio del plan. */
  currency?: string;
  className?: string;
}) {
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
      animated={!isKeyboardDriven()}
      transformTiming={{ duration: 300, easing: EASE_OUT }}
      opacityTiming={{ duration: 200, easing: EASE_OUT }}
      className={cn(
        "[&::part(decimal)]:text-muted-foreground [&::part(fraction)]:text-muted-foreground tabular-nums [--number-flow-mask-height:0.15em]",
        className,
      )}
    />
  );
}
