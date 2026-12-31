"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";

import { ChartLegend } from "~/components/charts/chart-legend";
import { HeroPanel } from "~/components/common/hero-panel";
import { InfoHint } from "~/components/common/info-hint";
import { MoneyFigure } from "~/components/common/money";
import { Stat } from "~/components/common/stat";
import { useAppSettings } from "~/hooks/use-app-settings";
import type { CivilDate } from "~/lib/civil-date";
import { ofPeriod } from "~/lib/format";
import { averageIncome, type IncomeCycle } from "~/lib/reports";
import { capitalize } from "~/lib/text";

const IncomeChart = dynamic(() => import("~/components/charts/income-chart"), {
  ssr: false,
  loading: () => <div className="h-44 @2xl:h-56" />,
});

const SOURCE = "Ingresos registrados con fecha del periodo.";

/**
 * Lo que llegó a la cuenta en cada periodo. Señalar una barra lleva las cifras a
 * ese periodo; elegirla abre su lista.
 */
export function IncomeHistoryPanel({
  cycles,
  hasTaxes,
  selected,
  onSelect,
  control,
  today,
}: {
  /** `null` mientras cargan. */
  cycles: IncomeCycle[] | null;
  /** En el espacio se registran impuestos; si no, esas cifras sobran. */
  hasTaxes: boolean;
  selected: number;
  onSelect: (cycle: IncomeCycle) => void;
  control?: React.ReactNode;
  today: CivilDate;
}) {
  const { cycleStartDay, formatAmount, formatPercent } = useAppSettings();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const onActiveChange = useCallback(
    (index: number | null) => setActiveIndex(index),
    [],
  );

  const isLoading = cycles === null;
  const shown = cycles?.[activeIndex ?? selected];
  const usual = averageIncome(cycles ?? []);
  const hasIva = cycles?.some(({ iva }) => iva > 0) ?? false;

  return (
    <HeroPanel
      label="Historial de ingresos"
      title={`Neto ${shown ? ofPeriod(shown, cycleStartDay, today) : ""}`}
      hint={
        <InfoHint label="el neto" source={SOURCE}>
          Lo que llegó a tu cuenta: lo cobrado más IVA, menos el ISR que te
          retuvieron. Elige una barra para abrir ese periodo.
        </InfoHint>
      }
      control={control}
      value={shown ? shown.net : null}
      peers={cycles?.map(({ net }) => net)}
      note={
        <p className="text-muted-foreground text-ui tabular-nums">
          {shown
            ? describeCycle(
                shown,
                usual && formatPercent((shown.net / usual.amount) * 100),
              )
            : null}
        </p>
      }
      stats={
        hasTaxes ? (
          <>
            <Stat
              label="Cobrado"
              hint={
                <InfoHint label="lo cobrado" source={SOURCE}>
                  Antes de impuestos: el subtotal de tus facturas y lo que
                  cobraste sin factura.
                </InfoHint>
              }
              isLoading={isLoading}
              value={<MoneyFigure value={shown?.base ?? 0} />}
              note="Antes de impuestos"
            />
            <Stat
              label="Más IVA trasladado"
              hint={
                <InfoHint label="el IVA trasladado" source={SOURCE}>
                  Tu cliente te lo paga, pero no es tuyo: se declara al SAT
                  menos el IVA de tus gastos facturados.
                </InfoHint>
              }
              isLoading={isLoading}
              value={<MoneyFigure value={shown?.iva ?? 0} />}
              note="Por declarar"
            />
            <Stat
              label="Menos ISR retenido"
              hint={
                <InfoHint label="el ISR retenido" source={SOURCE}>
                  Quien te pagó lo entregó al SAT a tu nombre. Se descuenta del
                  ISR que te toque pagar.
                </InfoHint>
              }
              isLoading={isLoading}
              value={<MoneyFigure value={shown?.isr ?? 0} />}
              note="Ya pagado por tu cliente"
            />
          </>
        ) : (
          <HistoryStats cycles={cycles} usual={usual} today={today} />
        )
      }
    >
      <IncomeChart
        cycles={cycles ?? []}
        hasIva={hasIva}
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
        className="min-h-12 content-start px-2 pt-1 pb-2 @md:min-h-0"
        items={[
          {
            label: hasIva ? "Neto sin IVA" : "Neto",
            color: "var(--chart-3)",
            mark: "bar" as const,
          },
          ...(hasIva
            ? [
                {
                  label: "IVA trasladado",
                  color: "var(--chart-3)",
                  mark: "dither" as const,
                },
              ]
            : []),
          ...(usual
            ? [
                {
                  label: "Promedio",
                  color: "var(--muted-foreground)",
                  mark: "dashed" as const,
                  value: formatAmount(usual.amount),
                },
              ]
            : []),
        ]}
      />
    </HeroPanel>
  );
}

function HistoryStats({
  cycles,
  usual,
  today,
}: {
  cycles: IncomeCycle[] | null;
  usual: ReturnType<typeof averageIncome>;
  today: CivilDate;
}) {
  const { cycleStartDay } = useAppSettings();
  const isLoading = cycles === null;
  const count = cycles?.reduce((sum, cycle) => sum + cycle.count, 0) ?? 0;
  const best = cycles?.reduce((max, cycle) =>
    cycle.net > max.net ? cycle : max,
  );

  return (
    <>
      <Stat
        label="Promedio"
        hint={
          <InfoHint
            label="el promedio"
            source="Periodos cerrados que se ven en la gráfica."
          >
            Cuenta desde tu primer ingreso. El periodo que sigue abierto queda
            fuera.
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
      <Stat
        label="Tu mejor periodo"
        isLoading={isLoading}
        value={<MoneyFigure value={best?.net ?? 0} />}
        note={
          best && best.net > 0
            ? capitalize(
                ofPeriod(best, cycleStartDay, today).replace(/^del? /, ""),
              )
            : undefined
        }
      />
      <Stat
        label={`En ${cycles?.length ?? 12} periodos`}
        isLoading={isLoading}
        value={
          <MoneyFigure
            value={cycles?.reduce((sum, { net }) => sum + net, 0) ?? 0}
          />
        }
        note={count === 1 ? "1 ingreso" : `${count} ingresos`}
      />
    </>
  );
}

function describeCycle(
  { count, isPartial }: IncomeCycle,
  /** Ya con formato; vacío si no hay contra qué comparar. */
  ofUsual?: string | null,
) {
  const until = isPartial ? " hasta hoy" : "";
  if (count === 0) return `Sin ingresos registrados${until}`;

  const total = `${count === 1 ? "1 ingreso" : `${count} ingresos`}${until}`;
  return ofUsual ? `${total}, ${ofUsual} del promedio` : total;
}
