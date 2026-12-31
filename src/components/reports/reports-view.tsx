"use client";

import { keepPreviousData } from "@tanstack/react-query";
import { ChartColumnBig } from "lucide-react";
import { useState } from "react";

import { EmptyState } from "~/components/common/empty-state";
import { ErrorState } from "~/components/common/error-state";
import { useExpenseDialog } from "~/components/expenses/expense-dialog-provider";
import { Page } from "~/components/layout/page";
import { usePeriod } from "~/components/providers/period-provider";
import { CategoryPanel } from "~/components/reports/category-panel";
import { DailyPanel } from "~/components/reports/daily-panel";
import { IncomePanel } from "~/components/reports/income-panel";
import { TaxReservePanel } from "~/components/reports/tax-reserve-panel";
import { type TrendLength, TrendPanel } from "~/components/reports/trend-panel";
import { Button } from "~/components/ui/button";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import { useSettled } from "~/hooks/use-settled";
import { inPeriod } from "~/lib/format";
import { cn } from "~/lib/utils";
import { api, type RouterOutputs } from "~/trpc/react";

type Analytics = RouterOutputs["useAnalytics"];
type Period = ReturnType<typeof usePeriod>;

const KEEP = { placeholderData: keepPreviousData } as const;

const hasFailed = (query: {
  isError: boolean;
  data: { result: unknown } | undefined;
}) => query.isError || (query.data !== undefined && !query.data.result);

export function Reports() {
  const period = usePeriod();
  const { from, to, month, year, latest } = period;
  const [length, setLength] = useState<TrendLength>(6);

  // La serie termina en el periodo vigente y no se mueve al elegir otro mes;
  // sólo retrocede si el elegido queda fuera de la ventana.
  const distance = (latest.year - year) * 12 + latest.month - month;
  const anchor = distance < length ? undefined : { month, year };

  const trend = api.useAnalytics.getTrend.useQuery(
    { count: length, anchor },
    KEEP,
  );
  const overview = api.useAnalytics.getOverview.useQuery(
    { from, to, previousFrom: period.previous.from },
    KEEP,
  );
  const income = api.useAnalytics.getIncomeByClient.useQuery(
    { from, to },
    KEEP,
  );
  const reserve = api.useAnalytics.getTaxReserve.useQuery({ from, to }, KEEP);

  const queries = [trend, overview, income, reserve];
  const failed = queries.filter(hasFailed);

  return (
    <ReportsView
      trend={trend.data?.result ?? null}
      overview={overview.data?.result ?? null}
      income={income.data?.result ?? null}
      reserve={reserve.data?.result ?? null}
      period={period}
      shownPeriod={useSettled(period, !overview.isPlaceholderData)}
      length={length}
      onLengthChange={setLength}
      isStale={overview.isPlaceholderData || income.isPlaceholderData}
      isTrendStale={trend.isPlaceholderData}
      onRetry={
        failed.length > 0
          ? () => failed.forEach((query) => void query.refetch())
          : undefined
      }
    />
  );
}

/** Misma pantalla sin datos: se ve mientras el servidor arma el reporte. */
export function ReportsSkeleton() {
  const period = usePeriod();

  return (
    <ReportsView
      trend={null}
      overview={null}
      income={null}
      reserve={null}
      period={period}
      shownPeriod={period}
      length={6}
    />
  );
}

function ReportsView({
  trend,
  overview,
  income,
  reserve,
  period,
  shownPeriod,
  length,
  onLengthChange,
  isStale = false,
  isTrendStale = false,
  onRetry,
}: {
  trend: Analytics["getTrend"]["result"];
  overview: Analytics["getOverview"]["result"];
  income: Analytics["getIncomeByClient"]["result"];
  reserve: Analytics["getTaxReserve"]["result"];
  /** El elegido. */
  period: Period;
  /** El de los datos que se ven: al cambiar de mes, sigue siendo el anterior
   *  hasta que llegan los nuevos. */
  shownPeriod: Period;
  length: TrendLength;
  onLengthChange?: (length: TrendLength) => void;
  isStale?: boolean;
  isTrendStale?: boolean;
  /** Presente cuando algo falló. */
  onRetry?: () => void;
}) {
  const { cycleStartDay } = useAppSettings();
  const { canWrite } = useWorkspace();
  const { openCreate } = useExpenseDialog();

  const cycles = trend?.cycles ?? null;
  const position = cycles?.findIndex(
    ({ month, year }) => month === period.month && year === period.year,
  );
  const selected =
    position === undefined || position < 0
      ? (cycles?.length ?? 1) - 1
      : position;

  const isEmpty =
    cycles?.every(
      ({ expenses, income: earned }) =>
        expenses.count === 0 && earned.count === 0,
    ) ?? false;
  const hasTaxes =
    reserve !== null &&
    (reserve.ivaTrasladadoCobrado > 0 || reserve.isrRetenido > 0);

  return (
    <Page title="Reportes" hasPeriod>
      {onRetry ? (
        <div className="surface">
          <ErrorState onRetry={onRetry} />
        </div>
      ) : isEmpty ? (
        <div className="surface">
          <EmptyState
            icon={ChartColumnBig}
            title="Todavía no hay qué comparar"
            description="Con tus primeros gastos e ingresos verás aquí cómo cambia cada mes."
            action={
              canWrite ? (
                <Button size="sm" onClick={() => openCreate()}>
                  Registrar gasto
                </Button>
              ) : null
            }
          />
        </div>
      ) : (
        <div className="grid gap-4">
          <div
            aria-busy={isTrendStale}
            className={cn(
              "transition-opacity duration-150",
              isTrendStale && "opacity-60",
            )}
          >
            <TrendPanel
              cycles={cycles}
              selected={selected}
              onSelect={({ month, year }) => period.setPeriod(month, year)}
              length={length}
              onLengthChange={(next) => onLengthChange?.(next)}
              today={period.today}
            />
          </div>

          <div
            aria-busy={isStale}
            className={cn(
              "grid gap-4 transition-opacity duration-150",
              isStale && "opacity-60",
            )}
          >
            <CategoryPanel overview={overview} period={shownPeriod} />
            <DailyPanel overview={overview} period={shownPeriod} />
            <IncomePanel
              income={income}
              where={inPeriod(shownPeriod.month, cycleStartDay)}
            />
            {hasTaxes ? <TaxReservePanel reserve={reserve} /> : null}
          </div>
        </div>
      )}
    </Page>
  );
}
