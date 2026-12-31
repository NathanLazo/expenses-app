"use client";

import { ArrowRight, Plus, Receipt, Repeat2, Tags } from "lucide-react";
import { keepPreviousData } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { CategoryBars } from "~/components/charts/category-bars";
import { EmptyState } from "~/components/common/empty-state";
import { ErrorState } from "~/components/common/error-state";
import { InfoHint } from "~/components/common/info-hint";
import { Panel } from "~/components/common/panel";
import { SpendPanel } from "~/components/dashboard/spend-panel";
import { StartPanel } from "~/components/dashboard/start-panel";
import { useExpenseDialog } from "~/components/expenses/expense-dialog-provider";
import { RowsSkeleton } from "~/components/common/list-row";
import { ExpenseRow } from "~/components/expenses/expense-list";
import { Page } from "~/components/layout/page";
import { usePeriod } from "~/components/providers/period-provider";
import { PendingCharges } from "~/components/subscriptions/pending-charges";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import { createHref } from "~/hooks/use-create-param";
import { useSettled } from "~/hooks/use-settled";
import { cn } from "~/lib/utils";
import { api, type RouterOutputs } from "~/trpc/react";

export type DashboardPeriod = ReturnType<typeof usePeriod>;

type Overview = NonNullable<
  RouterOutputs["useAnalytics"]["getOverview"]["result"]
>;

const TOP_CATEGORIES = 6;

export function Dashboard() {
  const period = usePeriod();
  const { data, isError, isPlaceholderData, refetch } =
    api.useAnalytics.getOverview.useQuery(
      {
        from: period.from,
        to: period.to,
        previousFrom: period.previous.from,
      },
      { placeholderData: keepPreviousData },
    );
  const shown = useSettled(period, !isPlaceholderData);
  const overview = data?.result ?? null;

  return (
    <DashboardView
      overview={overview}
      period={shown}
      isStale={isPlaceholderData}
      hasFailed={isError || (data !== undefined && !overview)}
      onRetry={() => void refetch()}
    />
  );
}

/** Misma pantalla sin datos: se ve mientras el servidor arma el resumen. */
export function DashboardSkeleton() {
  return <DashboardView overview={null} period={usePeriod()} />;
}

function DashboardView({
  overview,
  period,
  isStale = false,
  hasFailed = false,
  onRetry,
}: {
  overview: Overview | null;
  period: DashboardPeriod;
  isStale?: boolean;
  hasFailed?: boolean;
  onRetry?: () => void;
}) {
  const { formatAmount, formatPercent } = useAppSettings();
  const { canWrite } = useWorkspace();
  const { openCreate } = useExpenseDialog();
  const router = useRouter();

  const spending = overview?.categories.filter(({ total }) => total > 0) ?? [];
  const top = spending.slice(0, TOP_CATEGORIES);
  const topShare = overview?.spent
    ? (top.reduce((sum, { total }) => sum + total, 0) / overview.spent) * 100
    : 0;
  const nextCharges = overview?.nextCharges ?? [];
  const pending = overview?.upcoming.length ?? 0;
  const isEmptyWorkspace = overview?.categories.length === 0;

  return (
    <Page
      title="Inicio"
      hasPeriod
      action={
        isEmptyWorkspace
          ? {
              label: "Nueva categoría",
              onSelect: () => router.push(createHref("/categories")),
            }
          : { label: "Nuevo gasto", onSelect: () => openCreate() }
      }
    >
      {hasFailed && onRetry ? (
        <div className="surface">
          <ErrorState onRetry={onRetry} />
        </div>
      ) : isEmptyWorkspace ? (
        <div className="surface">
          <EmptyState
            icon={Tags}
            title="Crea tu primera categoría"
            description="Los gastos se agrupan por categoría, y cada una puede tener su propio límite."
            action={
              canWrite ? (
                <Button asChild size="sm" variant="outline">
                  <Link href={createHref("/categories")}>
                    <Plus />
                    Nueva categoría
                  </Link>
                </Button>
              ) : null
            }
          />
        </div>
      ) : overview?.isNew ? (
        <StartPanel canWrite={canWrite} onCreate={() => openCreate()} />
      ) : (
        <div
          aria-busy={isStale}
          className={cn(
            "grid gap-4 transition-opacity duration-150",
            isStale && "opacity-60",
          )}
        >
          <SpendPanel overview={overview} period={period} />

          <div
            className={cn(
              "grid gap-4",
              period.isCurrentPeriod && "@4xl:grid-cols-5",
            )}
          >
            <Panel
              title="En qué se va"
              className="@4xl:col-span-3"
              hint={
                <InfoHint
                  label="el gasto por categoría"
                  source="Gastos del periodo agrupados por categoría."
                >
                  Todas las barras usan la misma escala. La marca vertical es el
                  límite de la categoría y lo que lo rebasa va en rojo.
                </InfoHint>
              }
              actions={<MoreLink href="/reports">Reportes</MoreLink>}
              footer={
                !overview ? (
                  <Skeleton className="h-4 w-44" />
                ) : spending.length > top.length ? (
                  <span className="tabular-nums">
                    {`Estas ${top.length} suman ${formatPercent(topShare)} del gasto`}
                  </span>
                ) : null
              }
            >
              {!overview ? (
                <RowsSkeleton rows={TOP_CATEGORIES} />
              ) : top.length > 0 ? (
                <CategoryBars categories={top} />
              ) : (
                <EmptyState
                  icon={Tags}
                  title="Sin gastos todavía"
                  description="Aquí verás qué categorías pesan más en el periodo."
                />
              )}
            </Panel>

            {period.isCurrentPeriod ? (
              <Panel
                title="Próximos cobros"
                className="@4xl:col-span-2"
                hint={
                  <InfoHint
                    label="los próximos cobros"
                    source="Suscripciones activas, por fecha del siguiente cobro."
                  >
                    Se registran solos como gasto el día que toca. Hasta
                    entonces no cuentan en lo gastado.
                  </InfoHint>
                }
                actions={
                  <MoreLink href="/subscriptions">Suscripciones</MoreLink>
                }
                footer={
                  !overview ? (
                    <Skeleton className="h-4 w-44" />
                  ) : pending > 0 ? (
                    <>
                      <span>
                        {pending === 1
                          ? "1 cobro antes del cierre"
                          : `${pending} cobros antes del cierre`}
                      </span>
                      <span className="text-foreground ml-auto font-medium tabular-nums">
                        {formatAmount(overview.upcomingTotal)}
                      </span>
                    </>
                  ) : null
                }
              >
                {!overview ? (
                  <RowsSkeleton rows={TOP_CATEGORIES} />
                ) : nextCharges.length > 0 ? (
                  <PendingCharges charges={nextCharges} today={period.today} />
                ) : (
                  <EmptyState
                    icon={Repeat2}
                    title="Nada pendiente"
                    description={
                      canWrite
                        ? "Agrega lo que pagas cada mes y verás aquí qué cobro sigue."
                        : "No hay cobros recurrentes por llegar."
                    }
                    action={
                      canWrite ? (
                        <Button asChild size="sm" variant="outline">
                          <Link href={createHref("/subscriptions")}>
                            <Plus />
                            Nueva suscripción
                          </Link>
                        </Button>
                      ) : null
                    }
                  />
                )}
              </Panel>
            ) : null}
          </div>

          <Panel
            title="Movimientos recientes"
            actions={<MoreLink href="/expenses">Gastos</MoreLink>}
          >
            {!overview ? (
              <RowsSkeleton rows={6} />
            ) : overview.recent.length > 0 ? (
              <ul className="divide-y">
                {overview.recent.map((expense) => (
                  <ExpenseRow key={expense.id} expense={expense} showDate />
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={Receipt}
                title="Sin movimientos"
                description="Registra el primero a mano o mándale la foto de un ticket al chat."
                action={
                  canWrite ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openCreate()}
                    >
                      <Plus />
                      Nuevo gasto
                    </Button>
                  ) : null
                }
              />
            )}
          </Panel>
        </div>
      )}
    </Page>
  );
}

function MoreLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Button
      asChild
      variant="ghost"
      size="sm"
      className="text-muted-foreground -mr-2 font-normal"
    >
      <Link href={href}>
        {/* En un teléfono muy angosto basta la flecha: el título ya dice qué
            sigue. */}
        <span className="@max-xs:sr-only">{children}</span>
        <ArrowRight className="size-3.5" />
      </Link>
    </Button>
  );
}
