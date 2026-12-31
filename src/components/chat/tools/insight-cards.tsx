"use client";

import { SearchX } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useState } from "react";

import { BarRow } from "~/components/charts/bar-row";
import { CategoryBars } from "~/components/charts/category-bars";
import { ChartLegend } from "~/components/charts/chart-legend";
import { ResultCard, StatusLine } from "~/components/chat/tools/tool-shell";
import { useCycleOpener } from "~/components/chat/tools/use-cycle-opener";
import { TaxReserveFigures } from "~/components/reports/tax-reserve-panel";
import { usePeriod } from "~/components/providers/period-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import type { ChatTools } from "~/lib/chat-types";
import { addCivilDays, civilParts, civilToLocal } from "~/lib/civil-date";
import { formatDayTick, ofPeriod } from "~/lib/format";
import { clientLook, NO_CLIENT, roundToCents } from "~/lib/income";

const TrendChart = dynamic(() => import("~/components/charts/trend-chart"), {
  ssr: false,
  loading: () => <div className="h-44" />,
});

type Output<Name extends keyof ChatTools> = Extract<
  ChatTools[Name]["output"],
  { ok: true }
>;

/** Las que explican casi todo el gasto; el resto está en Reportes. */
const MAX_BARS = 4;

export function PeriodSummary({
  output,
}: {
  output: Output<"getPeriodSummary">;
}) {
  const { formatAmount, cycleStartDay } = useAppSettings();
  const { today } = usePeriod();
  const openCycle = useCycleOpener(output);
  const { from, to, totalSpent, income, balance, byCategory } = output;

  const day = (value: string) => formatDayTick(civilToLocal(value));
  const period = openCycle
    ? ofPeriod(
        { ...civilParts(from), startsOn: from, endsOn: to },
        cycleStartDay,
        today,
      )
    : `del ${day(from)} al ${day(addCivilDays(to, -1))}`;

  return (
    <ResultCard title={`Resumen ${period}`}>
      <Figures
        items={[
          { label: "Gastado", value: formatAmount(totalSpent) },
          { label: "Ingresos netos", value: formatAmount(income.net) },
          { label: "Balance", value: formatAmount(balance) },
        ]}
      />
      {byCategory.length > 0 ? (
        <div className="border-t py-1">
          <CategoryBars
            categories={byCategory
              .slice(0, MAX_BARS)
              .map(({ categoryId, limit, ...category }) => ({
                ...category,
                id: categoryId,
                budget: limit,
              }))}
            isStatic={!openCycle}
            onOpen={openCycle ?? undefined}
          />
        </div>
      ) : null}
    </ResultCard>
  );
}

export function TrendCard({ output }: { output: Output<"getTrend"> }) {
  const { formatAmount } = useAppSettings();
  const { cycles } = output;
  const [selected, setSelected] = useState(cycles.length - 1);
  const [active, setActive] = useState<number | null>(null);
  const onActiveChange = useCallback(
    (index: number | null) => setActive(index),
    [],
  );

  const shown = cycles[active ?? selected];
  if (!shown) return null;

  const title = shown.isPartial ? `${shown.label}, en curso` : shown.label;

  // Con un solo periodo no hay nada que comparar.
  if (cycles.length === 1) {
    return (
      <ResultCard title={title}>
        <Figures
          items={[
            { label: "Gastado", value: formatAmount(shown.spent) },
            { label: "Ingresos netos", value: formatAmount(shown.incomeNet) },
            { label: "Balance", value: formatAmount(shown.balance) },
          ]}
        />
      </ResultCard>
    );
  }

  return (
    <ResultCard
      title={title}
      aside={
        <>
          Balance{" "}
          <span className="text-foreground font-medium">
            {formatAmount(shown.balance)}
          </span>
        </>
      }
    >
      <TrendChart
        cycles={cycles.map(({ from, label, isPartial, spent, incomeNet }) => ({
          month: civilParts(from).month,
          label,
          isPartial,
          income: { net: incomeNet },
          expenses: { total: spent },
        }))}
        average={null}
        isLoading={false}
        selected={selected}
        onSelect={setSelected}
        onActiveChange={onActiveChange}
        className="@2xl:h-44"
      />
      <ChartLegend
        className="px-2 pt-1 pb-2"
        items={[
          {
            label: "Ingresos netos",
            color: "var(--chart-3)",
            mark: "bar",
            value: formatAmount(shown.incomeNet),
          },
          {
            label: "Gastos",
            color: "var(--chart-1)",
            mark: "bar",
            value: formatAmount(shown.spent),
          },
        ]}
      />
    </ResultCard>
  );
}

export function ClientShares({
  input,
  output,
}: {
  input: ChatTools["getIncomeByClient"]["input"];
  output: Output<"getIncomeByClient">;
}) {
  const { formatAmount, formatPercent } = useAppSettings();
  const openCycle = useCycleOpener(input);
  const { clients, totalNet } = output;

  if (clients.length === 0) {
    return (
      <StatusLine icon={SearchX}>No hay ingresos en ese periodo</StatusLine>
    );
  }

  const scale = Math.max(...clients.map(({ net }) => net), 1);
  const visible = clients.slice(0, MAX_BARS + 1);
  const rest = clients.slice(visible.length);

  return (
    <ResultCard title="Ingreso por cliente" aside={formatAmount(totalNet)}>
      <ul className="border-t py-1">
        {visible.map(({ id, count, net, sharePercent, ...client }) => (
          <BarRow
            key={id ?? NO_CLIENT}
            {...clientLook(client)}
            detail={count === 1 ? "1 ingreso" : `${count} ingresos`}
            value={net}
            scale={scale}
            amount={formatAmount(net)}
            note={formatPercent(sharePercent)}
            href={openCycle ? `/income?cliente=${id ?? NO_CLIENT}` : undefined}
            onOpen={openCycle ?? undefined}
          />
        ))}
      </ul>
      {rest.length > 0 ? (
        <p className="text-ui text-muted-foreground flex min-h-10 items-center justify-between gap-4 border-t px-4 tabular-nums">
          <span>
            {rest.length === 1
              ? "1 cliente más"
              : `${rest.length} clientes más`}
          </span>
          <span>
            {formatAmount(
              roundToCents(rest.reduce((sum, { net }) => sum + net, 0)),
            )}
          </span>
        </p>
      ) : null}
    </ResultCard>
  );
}

export const TaxReserveCard = ({
  output,
}: {
  output: Output<"getTaxReserve">;
}) => (
  <ResultCard title="Apartado sugerido de IVA">
    <TaxReserveFigures reserve={output} />
  </ResultCard>
);

/** Tres cifras: apiladas en una tarjeta angosta, en columnas si caben. */
function Figures({ items }: { items: { label: string; value: string }[] }) {
  return (
    <dl className="grid gap-1.5 px-4 pb-4 tabular-nums @md:grid-cols-3 @md:gap-4">
      {items.map(({ label, value }) => (
        <div
          key={label}
          className="flex items-baseline justify-between gap-4 @md:block"
        >
          <dt className="text-ui text-muted-foreground">{label}</dt>
          <dd className="text-title @md:text-figure font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
