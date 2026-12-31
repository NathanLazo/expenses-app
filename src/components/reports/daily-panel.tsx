"use client";

import dynamic from "next/dynamic";
import { useCallback, useMemo, useState } from "react";

import { ChartLegend } from "~/components/charts/chart-legend";
import { InfoHint } from "~/components/common/info-hint";
import { MoneyFigure } from "~/components/common/money";
import { Panel } from "~/components/common/panel";
import { SegmentedControl } from "~/components/common/segmented-control";
import type { usePeriod } from "~/components/providers/period-provider";
import { Skeleton } from "~/components/ui/skeleton";
import { useAppSettings } from "~/hooks/use-app-settings";
import { formatDayLabel } from "~/lib/format";
import { buildSpendDays, spentOn, summarizeDays } from "~/lib/reports";
import { capitalize } from "~/lib/text";
import type { RouterOutputs } from "~/trpc/react";

const DailyChart = dynamic(() => import("~/components/charts/daily-chart"), {
  ssr: false,
  loading: () => <div className="h-44 @2xl:h-56" />,
});

type Overview = NonNullable<
  RouterOutputs["useAnalytics"]["getOverview"]["result"]
>;

const SCOPES = [
  { value: "variable", label: "Variable" },
  { value: "all", label: "Todo" },
] as const;

/**
 * El ritmo de gasto. De entrada deja fuera los cobros recurrentes: una renta
 * tapa todo lo demás y no dice nada de los hábitos.
 */
export function DailyPanel({
  overview,
  period,
}: {
  /** `null` mientras carga. */
  overview: Overview | null;
  period: ReturnType<typeof usePeriod>;
}) {
  const { timeZone, formatAmount } = useAppSettings();
  const [scope, setScope] = useState<"variable" | "all">("variable");
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const onActiveChange = useCallback(
    (index: number | null) => setActiveIndex(index),
    [],
  );

  const days = useMemo(
    () =>
      buildSpendDays(overview?.daily ?? [], period, {
        timeZone,
        today: period.today,
      }),
    [overview, period, timeZone],
  );

  const canSplit = days.some(({ recurring }) => recurring > 0);
  const hasRecurring = canSplit && scope === "all";
  const { average, highest, quietDays } = summarizeDays(days, hasRecurring);
  const pointed = activeIndex === null ? undefined : days[activeIndex];

  return (
    <Panel
      title="Gasto por día"
      hint={
        <InfoHint
          label="el gasto por día"
          source="Gastos del periodo según su fecha."
        >
          Variable es lo que no viene de una suscripción. El promedio cuenta los
          días que ya pasaron, también los que no tuvieron gasto.
        </InfoHint>
      }
      actions={
        canSplit ? (
          <SegmentedControl
            label="Qué gastos incluir"
            options={SCOPES}
            value={scope}
            onValueChange={setScope}
          />
        ) : null
      }
      footer={
        highest ? (
          <>
            <span className="tabular-nums">
              {`El más alto: ${formatDayLabel(highest.on, period.today).toLowerCase()}, ${formatAmount(spentOn(highest, hasRecurring))}`}
            </span>
            <span className="tabular-nums @2xl:ml-auto">
              {quietDays === 0
                ? "Hubo gasto todos los días"
                : quietDays === 1
                  ? "1 día sin gasto"
                  : `${quietDays} días sin gasto`}
            </span>
          </>
        ) : null
      }
    >
      <div className="px-4 pb-2">
        <p className="text-muted-foreground text-ui">
          {pointed
            ? capitalize(formatDayLabel(pointed.on, period.today))
            : "En promedio, al día"}
        </p>
        {overview ? (
          <p className="text-figure font-medium">
            {pointed?.isFuture && spentOn(pointed, hasRecurring) === 0 ? (
              <span className="text-muted-foreground">Aún no llega</span>
            ) : (
              <MoneyFigure
                value={pointed ? spentOn(pointed, hasRecurring) : average}
              />
            )}
          </p>
        ) : (
          <Skeleton className="h-7 w-28" />
        )}
      </div>

      <div className="px-2 pb-2">
        <DailyChart
          days={days}
          hasRecurring={hasRecurring}
          average={average}
          isLoading={!overview}
          onActiveChange={onActiveChange}
        />
        <ChartLegend
          className="px-2 pt-1 pb-2"
          items={[
            {
              label: canSplit ? "Variable" : "Gastado",
              color: "var(--chart-1)",
              mark: "bar",
            },
            ...(hasRecurring
              ? [
                  {
                    label: "Recurrente",
                    color: "var(--chart-3)",
                    mark: "bar",
                  } as const,
                ]
              : []),
            {
              label: "Promedio",
              color: "var(--muted-foreground)",
              mark: "dashed",
            },
            { label: "Fin de semana", color: "var(--track)", mark: "bar" },
          ]}
        />
      </div>
    </Panel>
  );
}
