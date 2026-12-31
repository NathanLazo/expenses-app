"use client";

import {
  CardLink,
  ResultCard,
  StatusLine,
} from "~/components/chat/tools/tool-shell";
import { MovementRow } from "~/components/chat/tools/movement-row";
import { useCycleOpener } from "~/components/chat/tools/use-cycle-opener";
import { usePeriod } from "~/components/providers/period-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import type { ChatTools } from "~/lib/chat-types";
import { formatDayLabel, formatExpenseTitle } from "~/lib/format";
import {
  clientLook,
  formatIncomeTitle,
  hasTaxes,
  roundToCents,
} from "~/lib/income";
import { recurrenceLabel, recurrenceSuffix } from "~/lib/recurring";
import { SearchX } from "lucide-react";

/** En el chat se ve el principio; el resto sigue en su pantalla. */
const MAX_ROWS = 6;

const countOf = (total: number, one: string, many: string) =>
  `${total} ${total === 1 ? one : many}`;

type Range = { from?: string; to?: string };

function MovementList<T extends { id: string }>({
  title,
  aside,
  rows,
  total,
  range,
  href,
  place,
  children,
}: {
  title: string;
  aside?: string;
  rows: readonly T[];
  total: number;
  range?: Range;
  href: string;
  /** "Gastos" */
  place: string;
  children: (row: T) => React.ReactNode;
}) {
  const openCycle = useCycleOpener(range);
  const visible = rows.slice(0, MAX_ROWS);

  return (
    <ResultCard
      title={title}
      aside={aside}
      footer={
        // Sin un periodo que coincida, la otra pantalla enseñaría otra cosa.
        openCycle ? (
          <CardLink href={href} onClick={openCycle}>
            {total > visible.length
              ? `Ver los ${total} en ${place}`
              : `Ver en ${place}`}
          </CardLink>
        ) : null
      }
    >
      <ul className="divide-y border-t">
        {visible.map((row) => (
          <li key={row.id}>{children(row)}</li>
        ))}
      </ul>
    </ResultCard>
  );
}

const useShortDay = () => {
  const { today } = usePeriod();
  return (day: string) =>
    formatDayLabel(day, today, { isShort: true }).toLowerCase();
};

export function ExpenseList({
  input,
  output,
}: {
  input: ChatTools["listExpenses"]["input"];
  output: ChatTools["listExpenses"]["output"];
}) {
  const { formatAmount } = useAppSettings();
  const day = useShortDay();
  const { total, expenses } = output;

  if (total === 0) {
    return (
      <StatusLine icon={SearchX}>No encontré gastos que coincidan</StatusLine>
    );
  }

  return (
    <MovementList
      title={countOf(total, "gasto", "gastos")}
      // Sólo si están todos: la suma de una parte no dice nada.
      aside={
        expenses.length === total && total > 1
          ? formatAmount(sum(expenses.map(({ amount }) => amount)))
          : undefined
      }
      rows={expenses}
      total={total}
      range={input}
      href={
        input.categoryId
          ? `/expenses?categoria=${input.categoryId}`
          : "/expenses"
      }
      place="Gastos"
    >
      {(expense) => (
        <MovementRow
          icon={expense.category.icon}
          color={expense.category.color}
          title={formatExpenseTitle(expense)}
          detail={`${expense.category.name}, ${day(expense.date)}`}
          receipt={
            expense.image
              ? { url: expense.image, label: "Ver el ticket" }
              : null
          }
          amount={formatAmount(expense.amount)}
        />
      )}
    </MovementList>
  );
}

export function IncomeList({
  input,
  output,
}: {
  input: ChatTools["listIncomes"]["input"];
  output: ChatTools["listIncomes"]["output"];
}) {
  const { formatAmount } = useAppSettings();
  const day = useShortDay();
  const { total, incomes } = output;

  if (total === 0) {
    return (
      <StatusLine icon={SearchX}>No encontré ingresos que coincidan</StatusLine>
    );
  }

  return (
    <MovementList
      title={countOf(total, "ingreso", "ingresos")}
      aside={
        incomes.length === total && total > 1
          ? formatAmount(sum(incomes.map(({ net }) => net)))
          : undefined
      }
      rows={incomes}
      total={total}
      range={input}
      href={input.clientId ? `/income?cliente=${input.clientId}` : "/income"}
      place="Ingresos"
    >
      {(income) => {
        const look = clientLook(income.client);
        return (
          <MovementRow
            icon={look.icon}
            color={look.color}
            title={formatIncomeTitle(income)}
            detail={`${look.name}, ${day(income.date)}`}
            receipt={
              income.image
                ? { url: income.image, label: "Ver la factura" }
                : null
            }
            amount={formatAmount(income.net)}
            note={
              hasTaxes(income)
                ? `${formatAmount(income.amount)} base`
                : undefined
            }
          />
        );
      }}
    </MovementList>
  );
}

const STATUS_LABELS = {
  ACTIVE: null,
  PAUSED: "En pausa",
  CANCELED: "Cancelada",
} as const;

export function SubscriptionCards({
  output,
}: {
  output: ChatTools["listSubscriptions"]["output"];
}) {
  const { formatAmount } = useAppSettings();
  const day = useShortDay();
  const { subscriptions } = output;

  if (subscriptions.length === 0) {
    return (
      <StatusLine icon={SearchX}>No hay suscripciones registradas</StatusLine>
    );
  }

  const active = subscriptions.filter(({ status }) => status === "ACTIVE");
  const rest = subscriptions.filter(({ status }) => status !== "ACTIVE");
  const yearly = sum(active.map(({ yearlyAmount }) => yearlyAmount));

  return (
    <MovementList
      title={countOf(subscriptions.length, "suscripción", "suscripciones")}
      aside={active.length > 0 ? `${formatAmount(yearly)} al año` : undefined}
      rows={[
        ...active.sort((a, b) => a.nextOn.localeCompare(b.nextOn)),
        ...rest,
      ]}
      total={subscriptions.length}
      href="/subscriptions"
      place="Suscripciones"
    >
      {(item) => (
        <MovementRow
          icon={item.category.icon}
          color={item.category.color}
          title={item.name}
          detail={
            STATUS_LABELS[item.status] ??
            `${recurrenceLabel(item)}, próximo cobro ${day(item.nextOn)}`
          }
          amount={formatAmount(item.amount)}
          note={`por ${recurrenceSuffix(item)}`}
        />
      )}
    </MovementList>
  );
}

const sum = (amounts: number[]) =>
  roundToCents(amounts.reduce((total, amount) => total + amount, 0));
