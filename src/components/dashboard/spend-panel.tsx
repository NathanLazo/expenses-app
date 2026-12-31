"use client";

import { TrendingUp } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useMemo, useState } from "react";

import { ChartLegend, type LegendItem } from "~/components/charts/chart-legend";
import { Delta } from "~/components/common/delta";
import { EmptyState } from "~/components/common/empty-state";
import { HeroPanel } from "~/components/common/hero-panel";
import { InfoHint } from "~/components/common/info-hint";
import { MoneyFigure } from "~/components/common/money";
import { Stat } from "~/components/common/stat";
import { TextLink } from "~/components/common/text-link";
import type { DashboardPeriod } from "~/components/dashboard/dashboard";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import { createHref } from "~/hooks/use-create-param";
import { formatDayOfMonth, inPeriod, MONTH_NAMES } from "~/lib/format";
import { buildSpendPace } from "~/lib/spend-pace";
import { capitalize } from "~/lib/text";
import type { RouterOutputs } from "~/trpc/react";

const SpendPaceChart = dynamic(
  () => import("~/components/charts/spend-pace-chart"),
  { ssr: false, loading: () => <div className="h-44 @2xl:h-64" /> },
);

type Overview = NonNullable<
  RouterOutputs["useAnalytics"]["getOverview"]["result"]
>;

/** Con un presupuesto muy por encima del gasto, su línea aplastaría la curva;
 *  para eso ya está la cifra de lo que queda. */
const MAX_BUDGET_SCALE = 2;

/**
 * La pregunta de todos los días: cuánto va del mes y si se va bien. Al recorrer
 * la gráfica, la cifra grande y la comparación pasan a ese día.
 */
export function SpendPanel({
  overview,
  period,
}: {
  overview: Overview | null;
  period: DashboardPeriod;
}) {
  const { timeZone, cycleStartDay, monthlyBudget, formatAmount } =
    useAppSettings();
  const { previous, isCurrentPeriod } = period;
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const onActiveChange = useCallback(
    (index: number | null) => setActiveIndex(index),
    [],
  );

  const days = useMemo(
    () =>
      overview
        ? buildSpendPace({
            cycle: period,
            previous,
            timeZone,
            daily: overview.daily,
            previousDaily: overview.previousDaily,
            upcoming: overview.upcoming,
          })
        : [],
    [overview, period, previous, timeZone],
  );

  // Con corte el día 1 el periodo es un mes y se llama por su nombre.
  const isMonth = cycleStartDay === 1;
  const name = isMonth
    ? (MONTH_NAMES[period.month] ?? "").toLowerCase()
    : "este periodo";
  const previousName = isMonth
    ? (MONTH_NAMES[previous.month] ?? "").toLowerCase()
    : "el periodo anterior";

  const todayIndex = isCurrentPeriod ? period.daysElapsed : days.length - 1;
  const day = days[activeIndex ?? todayIndex];
  const isAhead = day ? day.actual === null : false;
  const shown = day ? (day.actual ?? day.expected ?? overview?.spent ?? 0) : 0;
  const isScrubbing = activeIndex !== null && day !== undefined;

  const title = !isScrubbing
    ? `Gastado ${inPeriod(period.month, cycleStartDay)}`
    : `${isAhead ? "Previsto" : "Gastado"} al ${formatDayOfMonth(day.on)}`;

  const highest = Math.max(
    ...days.map(({ actual, expected, previous: before }) =>
      Math.max(actual ?? 0, expected ?? 0, before),
    ),
    0,
  );
  // Sin gráfica nadie avisa que el puntero salió de ella.
  if (overview && highest === 0 && activeIndex !== null) setActiveIndex(null);

  const budgetLine =
    monthlyBudget && monthlyBudget <= highest * MAX_BUDGET_SCALE
      ? monthlyBudget
      : null;

  // Mientras carga se aparta el lugar de la leyenda completa.
  const hasPrevious = !overview || overview.previousSpent > 0;
  const hasUpcoming = overview
    ? days.some(({ expected }) => expected !== null)
    : isCurrentPeriod;
  const legend: LegendItem[] = [
    {
      label: capitalize(isMonth ? name : "Este periodo"),
      color: "var(--chart-1)",
    },
    ...(hasPrevious
      ? [
          {
            label: capitalize(isMonth ? previousName : "Periodo anterior"),
            color: "var(--chart-4)",
            value: day ? formatAmount(day.previous) : undefined,
          },
        ]
      : []),
    ...(hasUpcoming
      ? [
          {
            label: "Con cobros pendientes",
            color: "var(--chart-1)",
            mark: "dashed",
          } as const,
        ]
      : []),
  ];

  return (
    <HeroPanel
      label="Gasto del periodo"
      title={title}
      hint={
        <InfoHint
          label="lo gastado"
          source="Suma de los gastos registrados con fecha dentro del periodo."
        >
          Los cobros recurrentes cuentan desde el día en que se cargan. Mientras
          tanto aparecen como pendientes.
        </InfoHint>
      }
      value={overview ? shown : null}
      peers={[highest]}
      note={
        <Delta
          current={shown}
          previous={day?.previous ?? 0}
          reference={
            isCurrentPeriod || isScrubbing
              ? `${previousName} a esta fecha`
              : previousName
          }
          isLowerBetter
        />
      }
      stats={
        <>
          <BudgetStat overview={overview} period={period} />
          <IncomeStat overview={overview} />
          <BalanceStat overview={overview} />
        </>
      }
    >
      {overview && highest === 0 ? (
        // Una línea en cero necesitaría una escala inventada.
        <EmptyState
          icon={TrendingUp}
          title="Nada que comparar"
          description="No hay gastos en este periodo ni en el anterior."
          className="h-56 @md:h-51 @2xl:h-71"
        />
      ) : (
        <>
          <SpendPaceChart
            days={days}
            budget={budgetLine}
            isLoading={!overview}
            onActiveChange={onActiveChange}
            names={{
              actual: capitalize(name),
              previous: hasPrevious ? capitalize(previousName) : null,
            }}
          />
          <ChartLegend
            items={legend}
            className="min-h-12 content-start px-2 pt-1 pb-2 @md:min-h-0"
          />
        </>
      )}
    </HeroPanel>
  );
}

function BudgetStat({
  overview,
  period,
}: {
  overview: Overview | null;
  period: DashboardPeriod;
}) {
  const { monthlyBudget, formatAmount } = useAppSettings();
  const { canManage } = useWorkspace();

  if (!monthlyBudget) {
    return (
      <Stat
        label="Presupuesto"
        value={null}
        note={
          canManage ? (
            <TextLink href="/settings">Definir presupuesto</TextLink>
          ) : (
            "Todavía no hay uno definido"
          )
        }
      />
    );
  }

  const left = monthlyBudget - (overview?.spent ?? 0);
  const free = left - (overview?.upcomingTotal ?? 0);
  const { daysLeft, isCurrentPeriod } = period;

  const note =
    left < 0
      ? `El presupuesto es de ${formatAmount(monthlyBudget)}`
      : !isCurrentPeriod
        ? `De ${formatAmount(monthlyBudget)}`
        : free <= 0
          ? "Ya está comprometido en cobros pendientes"
          : `${formatAmount(free / Math.max(daysLeft, 1))} al día, ${
              daysLeft === 1 ? "queda 1 día" : `quedan ${daysLeft} días`
            }`;

  return (
    <Stat
      label={
        left < 0 ? "Te pasaste por" : isCurrentPeriod ? "Te queda" : "Te sobró"
      }
      hint={
        <InfoHint
          label="lo que queda"
          source={`Presupuesto del periodo: ${formatAmount(monthlyBudget)}.`}
        >
          Presupuesto menos lo gastado. El monto por día también descuenta los
          cobros pendientes.
        </InfoHint>
      }
      isLoading={!overview}
      value={
        <span className={left < 0 ? "text-destructive" : undefined}>
          <MoneyFigure value={Math.abs(left)} />
        </span>
      }
      note={note}
    />
  );
}

function IncomeStat({ overview }: { overview: Overview | null }) {
  const { canWrite } = useWorkspace();
  const count = overview?.income.count ?? 0;

  return (
    <Stat
      label="Ingresos netos"
      hint={
        <InfoHint
          label="los ingresos netos"
          source="Suma de los ingresos registrados en el periodo."
        >
          Lo que llegó a la cuenta: el monto más IVA, menos el ISR retenido.
        </InfoHint>
      }
      isLoading={!overview}
      value={<MoneyFigure value={overview?.income.net ?? 0} />}
      note={
        count > 0 ? (
          count === 1 ? (
            "1 ingreso"
          ) : (
            `${count} ingresos`
          )
        ) : canWrite ? (
          <TextLink href={createHref("/income")}>Nuevo ingreso</TextLink>
        ) : (
          "Sin ingresos en el periodo"
        )
      }
    />
  );
}

function BalanceStat({ overview }: { overview: Overview | null }) {
  const balance = overview ? overview.income.net - overview.spent : 0;

  return (
    <Stat
      label="Balance"
      isLoading={!overview}
      value={<MoneyFigure value={balance} />}
      note={
        balance < 0
          ? "Salió más de lo que entró"
          : "Ingresos netos menos gastos"
      }
    />
  );
}
