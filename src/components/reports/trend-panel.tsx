"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";

import { ChartLegend } from "~/components/charts/chart-legend";
import { HeroPanel } from "~/components/common/hero-panel";
import { InfoHint } from "~/components/common/info-hint";
import { MoneyFigure } from "~/components/common/money";
import { SegmentedControl } from "~/components/common/segmented-control";
import { Stat } from "~/components/common/stat";
import { useAppSettings } from "~/hooks/use-app-settings";
import type { TrendPoint } from "~/lib/api-types";
import type { CivilDate } from "~/lib/civil-date";
import { ofPeriod } from "~/lib/format";
import { averageSpend } from "~/lib/reports";

const TrendChart = dynamic(() => import("~/components/charts/trend-chart"), {
  ssr: false,
  loading: () => <div className="h-44 @2xl:h-64" />,
});

export type TrendLength = 6 | 12;

const LENGTHS = (["6", "12"] as const).map((value) => ({
  value,
  // Un solo elemento: el control separa a sus hijos.
  label: (
    <span>
      {value}
      <span aria-hidden className="@md:hidden">
        M
      </span>
      <span className="sr-only @md:not-sr-only"> meses</span>
    </span>
  ),
}));

/**
 * Lo que entra contra lo que sale. La gráfica también cambia el periodo de toda
 * la página: elegir una columna abre ese mes.
 */
export function TrendPanel({
  cycles,
  selected,
  onSelect,
  length,
  onLengthChange,
  today,
}: {
  /** `null` mientras cargan. */
  cycles: TrendPoint[] | null;
  selected: number;
  onSelect: (cycle: TrendPoint) => void;
  length: TrendLength;
  onLengthChange: (length: TrendLength) => void;
  today: CivilDate;
}) {
  const { cycleStartDay, formatPercent } = useAppSettings();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const onActiveChange = useCallback(
    (index: number | null) => setActiveIndex(index),
    [],
  );

  const isLoading = cycles === null;
  const shown = cycles?.[activeIndex ?? selected];
  const usual = averageSpend(cycles ?? []);
  const spent = shown?.expenses;
  const income = shown?.income;

  return (
    <HeroPanel
      label="Ingresos contra gastos"
      title={`Balance ${shown ? ofPeriod(shown, cycleStartDay, today) : ""}`}
      hint={
        <InfoHint
          label="el balance"
          source="Ingresos netos y gastos registrados en cada periodo."
        >
          Lo que llegó a la cuenta menos lo que se gastó. Elige una columna para
          ver ese periodo en toda la página.
        </InfoHint>
      }
      control={
        <SegmentedControl
          label="Cuántos periodos comparar"
          options={LENGTHS}
          value={length === 12 ? "12" : "6"}
          onValueChange={(value) => onLengthChange(value === "12" ? 12 : 6)}
        />
      }
      value={shown ? shown.balance : null}
      peers={cycles?.map(({ balance }) => balance)}
      note={
        <p className="text-muted-foreground text-ui tabular-nums">
          {shown ? describeBalance(shown, formatPercent) : null}
        </p>
      }
      stats={
        <>
          <Stat
            label="Ingresos netos"
            hint={
              <InfoHint
                label="los ingresos netos"
                source="Suma de los ingresos registrados en el periodo."
              >
                Lo que llegó a la cuenta: el monto más IVA, menos el ISR
                retenido.
              </InfoHint>
            }
            isLoading={isLoading}
            value={<MoneyFigure value={income?.net ?? 0} />}
            note={
              income?.count === 1
                ? "1 ingreso"
                : `${income?.count ?? 0} ingresos`
            }
          />
          <Stat
            label="Gastos"
            isLoading={isLoading}
            value={<MoneyFigure value={spent?.total ?? 0} />}
            note={
              spent && spent.recurring > 0
                ? `${formatPercent((spent.recurring / spent.total) * 100)} en cobros recurrentes`
                : spent?.count === 1
                  ? "1 gasto"
                  : `${spent?.count ?? 0} gastos`
            }
          />
          <Stat
            label="Gasto promedio"
            hint={
              <InfoHint
                label="el gasto promedio"
                source="Periodos cerrados que se ven en la gráfica."
              >
                Sirve para saber si un mes se salió de lo normal. El que sigue
                abierto no cuenta.
              </InfoHint>
            }
            isLoading={isLoading}
            value={usual ? <MoneyFigure value={usual.amount} /> : "Sin datos"}
            note={
              !usual
                ? "Hace falta un periodo cerrado"
                : usual.count === 1
                  ? "De 1 periodo cerrado"
                  : `De ${usual.count} periodos cerrados`
            }
          />
        </>
      }
    >
      <TrendChart
        cycles={cycles ?? []}
        average={usual?.amount ?? null}
        isLoading={isLoading}
        selected={selected}
        onSelect={(index) => {
          const cycle = cycles?.[index];
          if (cycle) onSelect(cycle);
        }}
        onActiveChange={onActiveChange}
      />
      <ChartLegend
        className="px-2 pt-1 pb-2"
        items={[
          { label: "Ingresos netos", color: "var(--chart-3)", mark: "bar" },
          { label: "Gastos", color: "var(--chart-1)", mark: "bar" },
          {
            label: "Gasto promedio",
            color: "var(--muted-foreground)",
            mark: "dashed",
          },
        ]}
      />
    </HeroPanel>
  );
}

function describeBalance(
  { income, balance, isPartial }: TrendPoint,
  formatPercent: (percent: number) => string,
) {
  const until = isPartial ? " hasta hoy" : "";
  if (income.net <= 0) return `Sin ingresos registrados${until}`;
  if (balance < 0) return `Salió más de lo que entró${until}`;
  return `Quedó el ${formatPercent((balance / income.net) * 100)} de lo que entró${until}`;
}
