"use client";

import type { IncomeKind, PaymentMethod } from "@prisma/client";
import { ArrowRight } from "lucide-react";

import { MovementRow } from "~/components/chat/tools/movement-row";
import { usePeriod } from "~/components/providers/period-provider";
import { Skeleton } from "~/components/ui/skeleton";
import { useAppSettings } from "~/hooks/use-app-settings";
import type { ChatExpense, ChatIncome } from "~/lib/chat-movements";
import type { ChatTools } from "~/lib/chat-types";
import { addCivilDays } from "~/lib/civil-date";
import {
  formatDayLabel,
  formatDayOfMonth,
  formatExpenseTitle,
} from "~/lib/format";
import {
  clientLook,
  formatIncomeTitle,
  getIncomeTotals,
  hasTaxes,
  INCOME_KIND_LABELS,
  PAYMENT_METHOD_LABELS,
} from "~/lib/income";
import {
  occurrencesBetween,
  recurrenceLabel,
  recurrenceSuffix,
} from "~/lib/recurring";
import { api } from "~/trpc/react";

/** Lo que muestra cada confirmación, antes y después de ejecutarse. */

type Input<Name extends keyof ChatTools> = ChatTools[Name]["input"];

const useDay = () => {
  const { today } = usePeriod();
  return (day: string) =>
    formatDayLabel(day, today, { isShort: true }).toLowerCase();
};

/** Una categoría recién creada tarda un momento en llegar a esta pantalla. */
function useCategory(id: string | undefined) {
  const { data } = api.useCategories.getAll.useQuery();
  return data?.result?.find((category) => category.id === id);
}

const Pending = () => <Skeleton className="my-0.5 inline-block h-3.5 w-24" />;

const receiptOf = (url: string | null | undefined, label: string) =>
  url ? { url, label } : null;

/* ---------------------------------------------------------------- gastos */

export function NewExpense({ input }: { input: Input<"createExpense"> }) {
  const { formatAmount } = useAppSettings();
  const day = useDay();
  const category = useCategory(input.categoryId);

  return (
    <MovementRow
      isLead
      icon={category?.icon ?? "🧾"}
      color={category?.color ?? "#8e8ea0"}
      title={
        input.description?.trim()
          ? input.description
          : (category?.name ?? "Gasto")
      }
      detail={category ? `${category.name}, ${day(input.date)}` : <Pending />}
      receipt={receiptOf(input.image, "Ver el ticket")}
      amount={formatAmount(input.amount)}
      note={input.iva ? `IVA ${formatAmount(input.iva)}` : undefined}
    />
  );
}

export function ExistingExpense({ expense }: { expense: ChatExpense }) {
  const { formatAmount } = useAppSettings();
  const day = useDay();

  return (
    <MovementRow
      isLead
      icon={expense.category.icon}
      color={expense.category.color}
      title={formatExpenseTitle(expense)}
      detail={`${expense.category.name}, ${day(expense.date)}`}
      receipt={receiptOf(expense.image, "Ver el ticket")}
      amount={formatAmount(expense.amount)}
    />
  );
}

export function EditedExpense({
  input,
  before,
}: {
  input: Input<"updateExpense">;
  before: ChatExpense;
}) {
  const { formatAmount } = useAppSettings();
  const day = useDay();
  const category = useCategory(input.categoryId);

  return (
    <>
      <ExistingExpense expense={before} />
      <Changes
        rows={[
          change("Monto", before.amount, input.amount, formatAmount),
          change("Fecha", before.date, input.date, day),
          change("Categoría", before.category.id, input.categoryId, (id) =>
            id === before.category.id
              ? before.category.name
              : (category?.name ?? "Otra categoría"),
          ),
          change("Descripción", before.description, input.description, orNone),
        ]}
      />
    </>
  );
}

/* -------------------------------------------------------------- ingresos */

function useClient(id: string | null | undefined) {
  const { data } = api.useClients.getAll.useQuery(undefined, {
    enabled: Boolean(id),
  });
  return data?.result?.find((client) => client.id === id);
}

export function NewIncome({ input }: { input: Input<"createIncome"> }) {
  const client = useClient(input.clientId);

  return (
    <IncomeBody
      income={{
        amount: input.amount,
        iva: input.iva ?? null,
        isr: input.isr ?? null,
        description: input.description ?? null,
        date: input.date,
        image: input.image ?? null,
        client: client ?? null,
      }}
      isClientPending={Boolean(input.clientId) && !client}
      extras={[
        input.kind && INCOME_KIND_LABELS[input.kind],
        input.project,
        input.paymentMethod && PAYMENT_METHOD_LABELS[input.paymentMethod],
      ]}
    />
  );
}

export const ExistingIncome = ({ income }: { income: ChatIncome }) => (
  <IncomeBody income={income} />
);

function IncomeBody({
  income,
  isClientPending = false,
  extras = [],
  hasBreakdown = hasTaxes(income),
}: {
  income: Pick<
    ChatIncome,
    "amount" | "iva" | "isr" | "description" | "date" | "image" | "client"
  >;
  isClientPending?: boolean;
  extras?: (string | undefined)[];
  hasBreakdown?: boolean;
}) {
  const { formatAmount } = useAppSettings();
  const day = useDay();
  const look = clientLook(income.client);
  const totals = getIncomeTotals(income);

  return (
    <>
      <MovementRow
        isLead
        icon={look.icon}
        color={look.color}
        title={formatIncomeTitle(income)}
        detail={
          isClientPending ? (
            <Pending />
          ) : (
            [look.name, day(income.date), ...extras].filter(Boolean).join(", ")
          )
        }
        receipt={receiptOf(income.image, "Ver la factura")}
        amount={formatAmount(totals.net)}
        note={hasTaxes(income) ? "Lo que te queda" : undefined}
      />
      {hasBreakdown ? (
        <dl className="text-ui grid gap-1.5 px-4 pb-3 tabular-nums">
          <Line label="Base" value={formatAmount(totals.base)} />
          {income.iva !== null ? (
            <Line label="IVA" value={`+${formatAmount(totals.iva)}`} />
          ) : null}
          {income.isr !== null ? (
            <Line label="ISR retenido" value={`-${formatAmount(totals.isr)}`} />
          ) : null}
        </dl>
      ) : null}
    </>
  );
}

export function EditedIncome({
  input,
  before,
}: {
  input: Input<"updateIncome">;
  before: ChatIncome;
}) {
  const { formatAmount } = useAppSettings();
  const day = useDay();
  const client = useClient(input.clientId);
  const money = (value: number | null) =>
    value === null ? "Sin capturar" : formatAmount(value);
  const after = {
    amount: input.amount ?? before.amount,
    iva: input.iva === undefined ? before.iva : input.iva,
    isr: input.isr === undefined ? before.isr : input.isr,
  };
  const isTaxed = hasTaxes(before) || hasTaxes(after);

  return (
    <>
      <IncomeBody income={before} hasBreakdown={false} />
      <Changes
        rows={[
          change(
            isTaxed ? "Base" : "Monto",
            before.amount,
            input.amount,
            formatAmount,
          ),
          change("IVA", before.iva, input.iva, money),
          change("ISR retenido", before.isr, input.isr, money),
          isTaxed
            ? change(
                "Lo que te queda",
                getIncomeTotals(before).net,
                getIncomeTotals(after).net,
                formatAmount,
              )
            : null,
          change("Fecha", before.date, input.date, day),
          change("Concepto", before.description, input.description, orNone),
          change("Cliente", before.clientId, input.clientId, (id) =>
            id === null
              ? "Sin cliente"
              : id === before.clientId
                ? (before.client?.name ?? "Sin cliente")
                : (client?.name ?? "Otro cliente"),
          ),
          change(
            "Tipo",
            before.kind,
            input.kind,
            (kind: IncomeKind) => INCOME_KIND_LABELS[kind],
          ),
          change("Proyecto", before.project, input.project, orNone),
          change(
            "Forma de pago",
            before.paymentMethod,
            input.paymentMethod,
            (method: PaymentMethod | null) =>
              method ? PAYMENT_METHOD_LABELS[method] : "Sin capturar",
          ),
        ]}
      />
    </>
  );
}

/* ---------------------------------------------------------------- lo demás */

export function NewSubscription({
  input,
}: {
  input: Input<"createSubscription">;
}) {
  const { formatAmount } = useAppSettings();
  const { today } = usePeriod();
  const category = useCategory(input.categoryId);
  const every = input.every ?? 1;
  const rule = { unit: input.unit, every, anchorOn: input.firstOn };

  // Con una fecha pasada, los cobros que ya ocurrieron también se registran.
  const past = occurrencesBetween(rule, input.firstOn, addCivilDays(today, 1));
  const isToday = past.length === 1 && input.firstOn === today;

  return (
    <>
      <MovementRow
        isLead
        icon={category?.icon ?? "🔁"}
        color={category?.color ?? "#8e8ea0"}
        title={input.name}
        detail={
          category ? (
            `${category.name}, ${recurrenceLabel(rule).toLowerCase()} desde el ${formatDayOfMonth(input.firstOn, today)}`
          ) : (
            <Pending />
          )
        }
        amount={formatAmount(input.amount)}
        note={`por ${recurrenceSuffix(rule)}`}
      />
      {past.length > 0 ? (
        <p className="text-ui bg-muted mx-4 mb-3 rounded-md px-3 py-2 text-pretty">
          {isToday
            ? "También registra el cobro de hoy."
            : `También registra ${past.length === 1 ? "el cobro que ya pasó" : `los ${past.length} cobros que ya pasaron`}, por ${formatAmount(past.length * input.amount)}.`}
        </p>
      ) : null}
    </>
  );
}

export function NewCategory({ input }: { input: Input<"createCategory"> }) {
  const { formatAmount } = useAppSettings();
  return (
    <MovementRow
      isLead
      icon={input.icon}
      color={input.color}
      title={input.name}
      detail={
        input.limit
          ? `Límite de ${formatAmount(input.limit)} por periodo`
          : "Sin límite"
      }
    />
  );
}

export const NewClient = ({ input }: { input: Input<"createClient"> }) => (
  <MovementRow
    isLead
    {...clientLook({ icon: input.icon, color: input.color })}
    title={input.name}
  />
);

/* ----------------------------------------------------------------- piezas */

const orNone = (text: string | null) => (text?.trim() ? text : "Sin texto");

type Change = { label: string; from: string; to: string };

/** Sólo lo que de verdad cambia; `undefined` significa que se queda igual. */
function change<T>(
  label: string,
  before: T,
  after: T | undefined,
  format: (value: T) => string,
): Change | null {
  return after === undefined || after === before
    ? null
    : { label, from: format(before), to: format(after) };
}

function Changes({ rows }: { rows: (Change | null)[] }) {
  const changes = rows.flatMap((row) => (row ? [row] : []));
  if (changes.length === 0) {
    return (
      <p className="text-ui text-muted-foreground px-4 pb-3">
        Queda igual que ahora.
      </p>
    );
  }

  return (
    <dl className="text-ui grid gap-1.5 px-4 pb-3 tabular-nums">
      {changes.map(({ label, from, to }) => (
        <Line
          key={label}
          label={label}
          value={
            <span className="flex flex-wrap items-center justify-end gap-x-2">
              <s className="text-muted-foreground decoration-from-font">
                <span className="sr-only">Antes: </span>
                {from}
              </s>
              <ArrowRight
                aria-hidden
                className="text-muted-foreground size-3.5 shrink-0"
              />
              <span className="font-medium [overflow-wrap:anywhere]">
                <span className="sr-only">Ahora: </span>
                {to}
              </span>
            </span>
          }
        />
      ))}
    </dl>
  );
}

function Line({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd className="min-w-0 text-right">{value}</dd>
    </div>
  );
}

/** Mientras se lee el movimiento que se va a cambiar o borrar. */
export function MovementSkeleton() {
  return (
    <div aria-hidden className="flex min-h-16 items-center gap-3 px-4 py-3">
      <Skeleton className="size-10 rounded-full" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-2/5" />
        <Skeleton className="h-3.5 w-1/3" />
      </div>
      <Skeleton className="h-6 w-24" />
    </div>
  );
}
