"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";

import { ChartLegend } from "~/components/charts/chart-legend";
import { HeroPanel } from "~/components/common/hero-panel";
import { InfoHint } from "~/components/common/info-hint";
import { MoneyFigure } from "~/components/common/money";
import { Stat } from "~/components/common/stat";
import type { Subscription } from "~/lib/api-types";
import type { CivilDate } from "~/lib/civil-date";
import { formatDayLabel, MONTH_NAMES } from "~/lib/format";
import { roundToCents } from "~/lib/income";
import {
  type Charge,
  type ChargeMonth,
  isOccasional,
  yearlyTotal,
} from "~/lib/subscriptions";
import { capitalize } from "~/lib/text";

const ForecastChart = dynamic(
  () => import("~/components/charts/forecast-chart"),
  { ssr: false, loading: () => <div className="h-44 @2xl:h-56" /> },
);

const monthName = ({ month, year }: ChargeMonth) =>
  `${(MONTH_NAMES[month] ?? "").toLowerCase()} de ${year}`;

/**
 * Cuánto pesan las suscripciones: la cifra es el promedio mensual y la gráfica,
 * lo que de verdad se va a cobrar cada mes. Elegir una barra abre ese mes en el
 * calendario.
 */
export function ForecastPanel({
  subscriptions,
  months,
  selected,
  onSelect,
  today,
}: {
  /** `null` mientras cargan. */
  subscriptions: Subscription[] | null;
  months: ChargeMonth[];
  selected: number;
  onSelect: (index: number) => void;
  today: CivilDate;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const onActiveChange = useCallback(
    (index: number | null) => setActiveIndex(index),
    [],
  );

  const isLoading = subscriptions === null;
  const active = (subscriptions ?? []).filter(
    ({ status }) => status === "ACTIVE",
  );
  const yearly = yearlyTotal(active);
  const monthly = roundToCents(yearly / 12);

  const pointed = activeIndex === null ? undefined : months[activeIndex];
  const next = active.reduce<Subscription | null>(
    (first, item) => (!first || item.nextOn < first.nextOn ? item : first),
    null,
  );
  const heaviest = months.reduce<ChargeMonth | null>(
    (max, month) => (!max || month.total > max.total ? month : max),
    null,
  );
  const heaviestCharge = heaviest?.charges
    .filter(({ subscription }) => isOccasional(subscription))
    .reduce<Charge | null>(
      (max, charge) => (!max || charge.amount > max.amount ? charge : max),
      null,
    );

  return (
    <HeroPanel
      label="Cuánto pesan tus suscripciones"
      title={pointed ? `En ${monthName(pointed)}` : "Al mes, en promedio"}
      hint={
        <InfoHint
          label="el promedio mensual"
          source="Suscripciones activas. Las pausadas y canceladas no cuentan."
        >
          Lo que pagas al año repartido en 12 meses. Así un seguro anual y un
          cobro semanal se pueden comparar.
        </InfoHint>
      }
      value={isLoading ? null : pointed ? pointed.total : monthly}
      peers={months.map(({ total }) => total)}
      stats={
        <>
          <Stat
            label="Al año"
            isLoading={isLoading}
            value={<MoneyFigure value={yearly} />}
            note={
              active.length === 1
                ? "1 suscripción activa"
                : `${active.length} suscripciones activas`
            }
          />
          <Stat
            label="Próximo cobro"
            isLoading={isLoading}
            value={next ? <MoneyFigure value={next.amount} /> : "Ninguno"}
            note={
              next
                ? `${next.name}, ${formatDayLabel(next.nextOn, today).toLowerCase()}`
                : undefined
            }
          />
          <Stat
            label="El mes más cargado"
            hint={
              <InfoHint
                label="el mes más cargado"
                source="Cobros previstos de los próximos 12 meses."
              >
                Los cobros anuales se juntan en su mes. Saberlo con tiempo
                permite apartar el dinero.
              </InfoHint>
            }
            isLoading={isLoading}
            value={
              heaviest && heaviest.total > 0 ? (
                <MoneyFigure value={heaviest.total} />
              ) : (
                "Ninguno"
              )
            }
            note={
              heaviest && heaviest.total > 0
                ? capitalize(
                    heaviestCharge
                      ? `${monthName(heaviest)}, toca ${heaviestCharge.subscription.name}`
                      : monthName(heaviest),
                  )
                : undefined
            }
          />
        </>
      }
    >
      <ForecastChart
        months={months}
        average={monthly}
        isLoading={isLoading}
        selected={selected}
        onSelect={onSelect}
        onActiveChange={onActiveChange}
      />
      <ChartLegend
        className="px-2 pt-1 pb-2"
        items={[
          { label: "Cobrado", color: "var(--chart-1)", mark: "bar" },
          { label: "Por cobrar", color: "var(--chart-1)", mark: "dither" },
          {
            label: "Promedio",
            color: "var(--muted-foreground)",
            mark: "dashed",
          },
        ]}
      />
    </HeroPanel>
  );
}
