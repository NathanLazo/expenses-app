"use client";

import { keepPreviousData } from "@tanstack/react-query";
import { Banknote, Plus, Search } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";

import { EmptyState } from "~/components/common/empty-state";
import { ErrorState } from "~/components/common/error-state";
import {
  AMOUNT_COLUMN_CLASS,
  RowsSkeleton,
} from "~/components/common/list-row";
import { type ListOrder, ListToolbar } from "~/components/common/list-toolbar";
import { personName } from "~/components/common/member-avatar";
import { ClientMenu, type ClientShare } from "~/components/income/client-menu";
import { ClientsDialog } from "~/components/income/clients-dialog";
import { IncomeHistoryPanel } from "~/components/income/income-history";
import {
  type IncomeActions,
  IncomeList,
  IncomeRow,
  netOf,
} from "~/components/income/income-list";
import { useIncomeDialogs } from "~/components/income/use-income-dialogs";
import { Page } from "~/components/layout/page";
import { usePeriod } from "~/components/providers/period-provider";
import { Button } from "~/components/ui/button";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import { useCreateParam } from "~/hooks/use-create-param";
import { useFilterParam } from "~/hooks/use-filter-param";
import { useSettled } from "~/hooks/use-settled";
import {
  type ClientWithTotals,
  hasFailed,
  type Income,
  type IncomeHistory,
} from "~/lib/api-types";
import { civilToday } from "~/lib/civil-date";
import { downloadCsv, toCsv } from "~/lib/csv";
import { indexOfPeriod, seriesAnchor } from "~/lib/cycles";
import { inPeriod } from "~/lib/format";
import {
  clientLook,
  formatIncomeTitle,
  INCOME_KIND_LABELS,
  INCOME_PERIODS,
  NO_CLIENT,
  PAYMENT_METHOD_LABELS,
  roundToCents,
} from "~/lib/income";
import { incomeByCycle } from "~/lib/reports";
import { includesWords } from "~/lib/search-match";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";

type Period = ReturnType<typeof usePeriod>;

const KEEP = { placeholderData: keepPreviousData } as const;

export function Incomes() {
  const period = usePeriod();
  const { from, to } = period;

  const incomes = api.useIncomes.getAll.useQuery({ from, to }, KEEP);
  const history = api.useAnalytics.getIncomeHistory.useQuery(
    { count: INCOME_PERIODS, anchor: seriesAnchor(period, INCOME_PERIODS) },
    KEEP,
  );
  const clients = api.useClients.getAll.useQuery();

  const failed = [incomes, history, clients].filter(hasFailed);

  return (
    <IncomeView
      incomes={incomes.data?.result ?? null}
      history={history.data?.result ?? null}
      clients={clients.data?.result ?? null}
      period={period}
      shownPeriod={useSettled(period, !incomes.isPlaceholderData)}
      isStale={incomes.isPlaceholderData}
      isHistoryStale={history.isPlaceholderData}
      onRetry={
        failed.length > 0
          ? () => failed.forEach((query) => void query.refetch())
          : undefined
      }
    />
  );
}

/** Misma pantalla sin datos: se ve mientras el servidor trae la lista. */
export function IncomesSkeleton() {
  const period = usePeriod();

  return (
    <IncomeView
      incomes={null}
      history={null}
      clients={null}
      period={period}
      shownPeriod={period}
    />
  );
}

function IncomeView({
  incomes,
  history,
  clients,
  period,
  shownPeriod,
  isStale = false,
  isHistoryStale = false,
  onRetry,
}: {
  incomes: Income[] | null;
  history: IncomeHistory | null;
  clients: ClientWithTotals[] | null;
  /** El elegido. */
  period: Period;
  /** El de la lista que se ve: al cambiar de mes, sigue siendo el anterior hasta
   *  que llega la nueva. */
  shownPeriod: Period;
  isStale?: boolean;
  isHistoryStale?: boolean;
  /** Presente cuando algo falló. */
  onRetry?: () => void;
}) {
  const { cycleStartDay, currency, timeZone, formatAmount } = useAppSettings();
  const { canWrite } = useWorkspace();

  const [order, setOrder] = useState<ListOrder>("fecha");
  const [search, setSearch] = useState("");
  const query = useDeferredValue(search.trim());
  const [clientParam, setClientId] = useFilterParam("cliente");
  const [areClientsOpen, setAreClientsOpen] = useState(false);
  const [clientsSession, setClientsSession] = useState(0);

  const { dialogs, openCreate, openEdit, requestDelete } = useIncomeDialogs(
    clients ?? [],
  );
  useCreateParam(() => openCreate());

  const shares = useMemo(
    () => sharesOf(history ?? [], clients ?? []),
    [history, clients],
  );
  const client = useMemo(() => {
    const known = shares.find(({ id }) => id === clientParam);
    if (known) return known;
    // Alguien sin pagos en la gráfica también se puede elegir desde un enlace.
    const other = clients?.find(({ id }) => id === clientParam);
    return other ? { ...clientLook(other), id: other.id, net: 0 } : null;
  }, [shares, clients, clientParam]);
  const clientId = client?.id ?? null;

  const cycles = useMemo(
    () => (history ? incomeByCycle(history, clientId) : null),
    [history, clientId],
  );
  const hasTaxes =
    history?.some((cycle) =>
      cycle.clients.some(({ iva, isr }) => iva > 0 || isr > 0),
    ) ?? true;
  const isNew = history?.every((cycle) => cycle.clients.length === 0) ?? false;

  const visible = useMemo(() => {
    const rows = (incomes ?? []).filter(
      (income) =>
        (!clientId || (income.clientId ?? NO_CLIENT) === clientId) &&
        includesWords(
          [
            formatIncomeTitle(income),
            income.client?.name,
            income.project,
            INCOME_KIND_LABELS[income.kind],
            income.amount,
            formatAmount(income.amount),
            formatAmount(netOf(income)),
          ].join(" "),
          query,
        ),
    );
    return order === "monto" ? rows.sort((a, b) => netOf(b) - netOf(a)) : rows;
  }, [incomes, clientId, query, order, formatAmount]);

  const total = roundToCents(
    visible.reduce((sum, income) => sum + netOf(income), 0),
  );
  const where = inPeriod(shownPeriod.month, cycleStartDay);
  const create = () =>
    openCreate({ clientId: clientId === NO_CLIENT ? null : clientId });

  const actions: IncomeActions = {
    onEdit: openEdit,
    onRepeat: openCreate,
    onDelete: requestDelete,
  };

  const exportCsv = () =>
    downloadCsv(
      `ingresos-${shownPeriod.startsOn.slice(0, 7)}.csv`,
      toCsv(
        [
          [
            ...["Fecha", "Concepto", "Cliente", "Proyecto", "Tipo"],
            ...["Cobrado", "IVA", "ISR retenido", "Neto"],
            ...["Forma de pago", "Registró"],
          ],
          ...visible.map((income) => [
            civilToday(timeZone, income.date),
            income.description,
            income.client?.name ?? null,
            income.project,
            INCOME_KIND_LABELS[income.kind],
            income.amount,
            income.iva,
            income.isr,
            netOf(income),
            income.paymentMethod
              ? PAYMENT_METHOD_LABELS[income.paymentMethod]
              : null,
            income.createdBy ? personName(income.createdBy) : null,
          ]),
        ],
        currency,
      ),
    );

  return (
    <Page
      title="Ingresos"
      hasPeriod
      action={{ label: "Nuevo ingreso", onSelect: create }}
      className="gap-4"
    >
      {onRetry ? (
        <div className="surface">
          <ErrorState onRetry={onRetry} />
        </div>
      ) : (
        <>
          {isNew ? null : (
            <div
              aria-busy={isHistoryStale}
              className={cn(
                "transition-opacity duration-150",
                isHistoryStale && "opacity-60",
              )}
            >
              <IncomeHistoryPanel
                cycles={cycles}
                hasTaxes={hasTaxes}
                selected={cycles ? indexOfPeriod(cycles, period) : 0}
                onSelect={({ month, year }) => period.setPeriod(month, year)}
                today={period.today}
                control={
                  history && clients ? (
                    <ClientMenu
                      shares={shares}
                      value={client}
                      onValueChange={setClientId}
                      onManage={
                        canWrite
                          ? () => {
                              setClientsSession((session) => session + 1);
                              setAreClientsOpen(true);
                            }
                          : undefined
                      }
                    />
                  ) : null
                }
              />
            </div>
          )}

          <section
            aria-label="Lista de ingresos"
            aria-busy={isStale}
            className="surface flex flex-1 flex-col overflow-clip"
          >
            <ListToolbar
              searchLabel="Buscar en los ingresos del periodo"
              search={search}
              onSearchChange={setSearch}
              order={order}
              onOrderChange={setOrder}
              onExport={visible.length > 0 ? exportCsv : undefined}
            />

            {client ? (
              <div className="text-ui flex h-10 shrink-0 items-center gap-2 border-t px-4">
                <span className="text-muted-foreground">Sólo</span>
                <span className="truncate font-medium">{client.name}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground -mr-2 ml-auto h-7 px-2"
                  onClick={() => setClientId(null)}
                >
                  Ver todos
                </Button>
              </div>
            ) : null}

            {!incomes ? (
              <div className="border-t">
                <RowsSkeleton rows={5} />
              </div>
            ) : visible.length > 0 ? (
              <div
                className={cn(
                  "transition-opacity duration-150",
                  isStale && "opacity-60",
                )}
              >
                {order === "monto" ? (
                  <ul className="divide-y border-t">
                    {visible.map((income) => (
                      <IncomeRow
                        key={income.id}
                        income={income}
                        showDate
                        {...actions}
                      />
                    ))}
                  </ul>
                ) : (
                  <IncomeList incomes={visible} {...actions} />
                )}
                <footer
                  className={cn(
                    "text-ui flex h-11 items-center justify-between gap-4 border-t px-4",
                    canWrite && AMOUNT_COLUMN_CLASS,
                  )}
                >
                  <span className="text-muted-foreground">
                    {visible.length === 1
                      ? "1 ingreso"
                      : `${visible.length} ingresos`}
                  </span>
                  <span className="font-medium tabular-nums">
                    {formatAmount(total)}
                  </span>
                </footer>
              </div>
            ) : query ? (
              <EmptyState
                icon={Search}
                title="Nada coincide"
                description="Prueba con otra palabra o borra la búsqueda para ver todo el periodo."
                className="border-t"
                action={
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSearch("")}
                  >
                    Borrar búsqueda
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={Banknote}
                title={
                  client && client.id !== NO_CLIENT
                    ? `Nada de ${client.name} ${where}`
                    : `Sin ingresos ${where}`
                }
                description={
                  canWrite
                    ? "Registra lo que cobraste y, si facturaste, cuánto fue de IVA y de ISR."
                    : undefined
                }
                className="border-t"
                action={
                  canWrite ? (
                    <Button size="sm" variant="outline" onClick={create}>
                      <Plus />
                      Registrar ingreso
                    </Button>
                  ) : null
                }
              />
            )}
          </section>
        </>
      )}

      {dialogs}
      <ClientsDialog
        key={clientsSession}
        open={areClientsOpen}
        onOpenChange={setAreClientsOpen}
        clients={clients ?? []}
      />
    </Page>
  );
}

/** Quiénes pagaron en los periodos de la gráfica, de mayor a menor. */
function sharesOf(
  history: IncomeHistory,
  clients: ClientWithTotals[],
): ClientShare[] {
  const nets = new Map<string | null, number>();
  for (const cycle of history) {
    for (const { clientId, net } of cycle.clients) {
      nets.set(clientId, (nets.get(clientId) ?? 0) + net);
    }
  }
  // Si nadie tiene cliente, no hay nada que separar.
  if (nets.size === 0 || (nets.size === 1 && nets.has(null))) return [];

  return Array.from(nets, ([id, net]) => ({
    ...clientLook(clients.find((client) => client.id === id)),
    id: id ?? NO_CLIENT,
    net: roundToCents(net),
  })).sort((a, b) => b.net - a.net);
}
