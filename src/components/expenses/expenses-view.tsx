"use client";

import { keepPreviousData } from "@tanstack/react-query";
import { Download, Plus, Receipt, Search } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useDeferredValue, useMemo, useState } from "react";

import { EmptyState } from "~/components/common/empty-state";
import { ErrorState } from "~/components/common/error-state";
import { personName } from "~/components/common/member-avatar";
import { MoneyFigure } from "~/components/common/money";
import { SegmentedControl } from "~/components/common/segmented-control";
import {
  CategoryFilter,
  type CategoryShare,
} from "~/components/expenses/category-filter";
import { useExpenseDialog } from "~/components/expenses/expense-dialog-provider";
import {
  AMOUNT_COLUMN_CLASS,
  DayHeader,
  ExpenseList,
  ExpenseRow,
  RowsSkeleton,
} from "~/components/expenses/expense-list";
import { Page } from "~/components/layout/page";
import { PAGE_SEARCH_PROPS } from "~/components/layout/use-shortcuts";
import { usePeriod } from "~/components/providers/period-provider";
import {
  type PendingCharge,
  PendingCharges,
} from "~/components/subscriptions/pending-charges";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Skeleton } from "~/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "~/components/ui/tooltip";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import { useSettled } from "~/hooks/use-settled";
import type { ExpenseWithCategory } from "~/lib/api-types";
import { civilToday } from "~/lib/civil-date";
import { downloadCsv, toCsv } from "~/lib/csv";
import { formatExpenseTitle, inPeriod } from "~/lib/format";
import { roundToCents } from "~/lib/income";
import { includesWords } from "~/lib/search-match";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";

type Order = "fecha" | "monto";

const ORDERS = [
  { value: "fecha", label: "Fecha" },
  { value: "monto", label: "Monto" },
] as const;

const sumOf = (rows: { amount: number }[]) =>
  roundToCents(rows.reduce((total, { amount }) => total + amount, 0));

export function Expenses() {
  const period = usePeriod();
  const { from, to, isCurrentPeriod } = period;

  const expenses = api.useExpenses.getAll.useQuery(
    { from, to },
    { placeholderData: keepPreviousData },
  );
  // Un periodo cerrado ya no espera cobros.
  const pending = api.useRecurring.getPending.useQuery(
    { to },
    { enabled: isCurrentPeriod },
  );

  const isStale = expenses.isPlaceholderData;
  const isReady =
    expenses.data !== undefined && !(isCurrentPeriod && pending.isLoading);

  return (
    <ExpensesView
      expenses={isReady ? (expenses.data?.result ?? null) : null}
      pending={isCurrentPeriod ? (pending.data?.result ?? []) : []}
      period={useSettled(period, !isStale)}
      isStale={isStale}
      hasFailed={
        expenses.isError ||
        (expenses.data !== undefined && !expenses.data.result)
      }
      onRetry={() => void expenses.refetch()}
    />
  );
}

/** Misma pantalla sin datos: se ve mientras el servidor trae la lista. */
export function ExpensesSkeleton() {
  return <ExpensesView expenses={null} pending={[]} period={usePeriod()} />;
}

function ExpensesView({
  expenses,
  pending,
  period,
  isStale = false,
  hasFailed = false,
  onRetry,
}: {
  expenses: ExpenseWithCategory[] | null;
  pending: PendingCharge[];
  period: ReturnType<typeof usePeriod>;
  isStale?: boolean;
  hasFailed?: boolean;
  onRetry?: () => void;
}) {
  const { cycleStartDay, currency, timeZone, formatAmount } = useAppSettings();
  const { canWrite } = useWorkspace();
  const { openCreate } = useExpenseDialog();

  const [order, setOrder] = useState<Order>("fecha");
  const [search, setSearch] = useState("");
  const query = useDeferredValue(search.trim());
  const categoryId = useSearchParams().get("categoria");

  const setCategoryId = (id: string | null) => {
    // La lista ya está completa en el navegador: cambiar la dirección así no
    // vuelve a pedir la página.
    const params = new URLSearchParams(window.location.search);
    if (id) params.set("categoria", id);
    else params.delete("categoria");
    const next = params.toString();
    window.history.replaceState(null, "", next ? `?${next}` : "?");
  };

  const shares = useMemo(() => sharesOf(expenses ?? []), [expenses]);
  const selected = shares.find(({ id }) => id === categoryId) ?? null;

  const visible = useMemo(() => {
    const rows = (expenses ?? []).filter(
      (expense) =>
        (!categoryId || expense.categoryId === categoryId) &&
        includesWords(
          `${formatExpenseTitle(expense)} ${expense.category.name} ${expense.amount} ${formatAmount(expense.amount)}`,
          query,
        ),
    );
    return order === "monto" ? rows.sort((a, b) => b.amount - a.amount) : rows;
  }, [expenses, categoryId, query, order, formatAmount]);

  const visiblePending = pending.filter(
    ({ category, name }) =>
      (!categoryId || category.id === categoryId) &&
      includesWords(`${name} ${category.name}`, query),
  );

  const total = sumOf(visible);
  const hasFilters = Boolean(categoryId) || query !== "";
  const where = inPeriod(period.month, cycleStartDay);

  const exportCsv = () =>
    downloadCsv(
      `gastos-${period.startsOn.slice(0, 7)}.csv`,
      toCsv(
        [
          ["Fecha", "Descripción", "Categoría", "Monto", "IVA", "Registró"],
          ...visible.map(({ date, description, category, amount, ...rest }) => [
            civilToday(timeZone, date),
            description,
            category.name,
            amount,
            rest.iva,
            rest.createdBy ? personName(rest.createdBy) : null,
          ]),
        ],
        currency,
      ),
    );

  const clear = () => {
    setSearch("");
    setCategoryId(null);
  };

  return (
    <Page
      title="Gastos"
      hasPeriod
      action={{
        label: "Nuevo gasto",
        onSelect: () => openCreate({ categoryId: selected?.id }),
      }}
      className="gap-4"
    >
      {hasFailed && onRetry ? (
        <div className="surface">
          <ErrorState onRetry={onRetry} />
        </div>
      ) : (
        <>
          <section aria-label="Resumen" className="surface space-y-4 p-4">
            {expenses ? (
              <>
                <div aria-live="polite">
                  <h2 className="text-muted-foreground text-ui">
                    {query
                      ? `Coincide con “${query}”`
                      : `${selected ? selected.name : "Gastado"} ${where}`}
                  </h2>
                  <p className="text-heading/tight font-medium">
                    <MoneyFigure value={total} />
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs tabular-nums">
                    {visible.length === 1
                      ? "1 gasto"
                      : `${visible.length} gastos`}
                    {visible.length > 1
                      ? `, ${formatAmount(total / visible.length)} en promedio`
                      : null}
                  </p>
                </div>
                {shares.length > 1 ? (
                  <CategoryFilter
                    categories={shares}
                    total={sumOf(expenses)}
                    count={expenses.length}
                    value={categoryId}
                    onValueChange={setCategoryId}
                  />
                ) : null}
              </>
            ) : (
              <SummarySkeleton title={`Gastado ${where}`} />
            )}
          </section>

          <section
            aria-label="Lista de gastos"
            aria-busy={isStale}
            className="surface flex flex-1 flex-col overflow-clip"
          >
            <div className="flex items-center gap-2 p-2">
              <div className="relative min-w-0 flex-1">
                <Search
                  aria-hidden
                  className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                />
                <Input
                  {...PAGE_SEARCH_PROPS}
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setSearch("");
                  }}
                  placeholder="Buscar"
                  aria-label="Buscar en los gastos del periodo"
                  className="h-8 border-transparent bg-transparent pl-9 shadow-none dark:bg-transparent"
                />
              </div>
              <SegmentedControl
                label="Ordenar por"
                options={ORDERS}
                value={order}
                onValueChange={setOrder}
              />
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground size-8"
                    aria-label="Descargar la lista en CSV"
                    disabled={visible.length === 0}
                    onClick={exportCsv}
                  >
                    <Download />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Descargar CSV</TooltipContent>
              </Tooltip>
            </div>

            {!expenses ? (
              <div className="border-t">
                <RowsSkeleton rows={8} />
              </div>
            ) : visible.length + visiblePending.length > 0 ? (
              <div
                className={cn(
                  "transition-opacity duration-150",
                  isStale && "opacity-60",
                )}
              >
                {visiblePending.length > 0 ? (
                  <section aria-label="Cobros pendientes">
                    <DayHeader
                      label="Pendientes, aún no suman"
                      total={formatAmount(sumOf(visiblePending))}
                    />
                    <PendingCharges
                      charges={visiblePending}
                      today={period.today}
                      rowClassName={canWrite ? AMOUNT_COLUMN_CLASS : undefined}
                    />
                  </section>
                ) : null}
                {order === "monto" ? (
                  <ul className="divide-y border-t">
                    {visible.map((expense) => (
                      <ExpenseRow key={expense.id} expense={expense} showDate />
                    ))}
                  </ul>
                ) : (
                  <ExpenseList expenses={visible} />
                )}
              </div>
            ) : hasFilters ? (
              <EmptyState
                icon={Search}
                title="Nada coincide"
                description="Prueba con otra palabra o quita los filtros para ver todo el periodo."
                className="border-t"
                action={
                  <Button size="sm" variant="outline" onClick={clear}>
                    Quitar filtros
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={Receipt}
                title={`Sin gastos ${where}`}
                description="Lo que registres con fecha de este periodo aparece aquí."
                className="border-t"
                action={
                  canWrite ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openCreate()}
                    >
                      <Plus />
                      Registrar gasto
                    </Button>
                  ) : null
                }
              />
            )}
          </section>
        </>
      )}
    </Page>
  );
}

function SummarySkeleton({ title }: { title: string }) {
  return (
    <>
      <div>
        <p className="text-muted-foreground text-ui">{title}</p>
        <Skeleton className="mt-1 h-8 w-44" />
        <Skeleton className="mt-2 h-3 w-36" />
      </div>
      <div className="space-y-3">
        <Skeleton className="h-2 w-full rounded-sm" />
        <div className="flex gap-2 overflow-hidden">
          {[72, 112, 128, 104, 120].map((width) => (
            <Skeleton
              key={width}
              className="h-8 shrink-0 pointer-coarse:h-10"
              style={{ width }}
            />
          ))}
        </div>
      </div>
    </>
  );
}

function sharesOf(expenses: ExpenseWithCategory[]): CategoryShare[] {
  const shares = new Map<string, CategoryShare>();
  for (const { category, amount } of expenses) {
    const share = shares.get(category.id);
    if (share) {
      share.total += amount;
      share.count += 1;
    } else {
      const { id, name, icon, color } = category;
      shares.set(id, { id, name, icon, color, total: amount, count: 1 });
    }
  }
  return [...shares.values()].sort((a, b) => b.total - a.total);
}
