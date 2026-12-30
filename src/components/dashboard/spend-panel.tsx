"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";

import { ChartLegend, type LegendItem } from "~/components/charts/chart-kit";
import { Delta } from "~/components/common/delta";
import { InfoHint } from "~/components/common/info-hint";
import { MoneyFigure } from "~/components/common/money";
import { Stat } from "~/components/common/stat";
import type { DashboardPeriod } from "~/components/dashboard/dashboard";
import { Skeleton } from "~/components/ui/skeleton";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import { createHref } from "~/hooks/use-create-param";
import { formatDayOfMonth, MONTH_NAMES } from "~/lib/format";
import { buildSpendPace } from "~/lib/spend-pace";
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
    ? isMonth
      ? `Gastado en ${name}`
      : "Gastado en el periodo"
    : `${isAhead ? "Previsto" : "Gastado"} al ${formatDayOfMonth(day.on)}`;

  const highest = Math.max(
    ...days.map(({ actual, expected, previous: before }) =>
      Math.max(actual ?? 0, expected ?? 0, before),
    ),
    0,
  );
  const budgetLine =
    monthlyBudget && monthlyBudget <= highest * MAX_BUDGET_SCALE
      ? monthlyBudget
      : null;

  const hasPrevious = (overview?.previousSpent ?? 0) > 0;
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
    ...(days.some(({ expected }) => expected !== null)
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
    <section
      aria-label="Gasto del periodo"
      className="surface grid overflow-hidden @4xl:grid-cols-[minmax(0,1fr)_16rem]"
    >
      <div className="flex min-w-0 flex-col overflow-clip pt-4">
        <div className="space-y-1 px-4">
          <div className="text-muted-foreground text-ui flex items-center gap-0.5">
            <h2>{title}</h2>
            <InfoHint
              label="lo gastado"
              source="Suma de los gastos registrados con fecha dentro del periodo."
            >
              Los cobros recurrentes cuentan desde el día en que se cargan.
              Mientras tanto aparecen como pendientes.
            </InfoHint>
          </div>
          {overview ? (
            <>
              <p className="text-hero -ml-0.5 font-medium tracking-tight">
                <MoneyFigure value={shown} />
              </p>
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
            </>
          ) : (
            <div className="space-y-2 py-1">
              <Skeleton className="h-11 w-56" />
              <Skeleton className="h-4 w-64" />
            </div>
          )}
        </div>

        <div className="mt-4 px-2 pb-2">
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
          <ChartLegend items={legend} className="px-2 pt-1 pb-2" />
        </div>
      </div>

      <dl className="divide-y border-t @4xl:grid @4xl:grid-rows-3 @4xl:border-t-0 @4xl:border-l">
        <BudgetStat overview={overview} period={period} />
        <IncomeStat overview={overview} />
        <BalanceStat overview={overview} />
      </dl>
    </section>
  );
}

const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

const NOTE_LINK_CLASS =
  "text-foreground decoration-border hover:decoration-foreground focus-visible:ring-ring/50 rounded-sm font-medium underline underline-offset-4 transition-colors duration-150 outline-none focus-visible:ring-[3px]";

const FigureSkeleton = () => <Skeleton className="h-7 w-28" />;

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
            <Link href="/settings" className={NOTE_LINK_CLASS}>
              Definir presupuesto
            </Link>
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

  const note = !overview
    ? undefined
    : left < 0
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
      value={
        overview ? (
          <span className={left < 0 ? "text-destructive" : undefined}>
            <MoneyFigure value={Math.abs(left)} />
          </span>
        ) : (
          <FigureSkeleton />
        )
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
      value={
        overview ? (
          <MoneyFigure value={overview.income.net} />
        ) : (
          <FigureSkeleton />
        )
      }
      note={
        !overview ? undefined : count > 0 ? (
          count === 1 ? (
            "1 ingreso"
          ) : (
            `${count} ingresos`
          )
        ) : canWrite ? (
          <Link href={createHref("/income")} className={NOTE_LINK_CLASS}>
            Registrar ingreso
          </Link>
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
      value={overview ? <MoneyFigure value={balance} /> : <FigureSkeleton />}
      note={
        !overview
          ? undefined
          : balance < 0
            ? "Salió más de lo que entró"
            : "Ingresos netos menos gastos"
      }
    />
  );
}
