"use client";

import { Copy, Pencil, Trash2 } from "lucide-react";

import { CategoryIcon } from "~/components/common/category-icon";
import {
  GroupHeader,
  ROW_CLASS,
  RowAuthor,
  RowMenu,
  RowReceipt,
  RowTitle,
} from "~/components/common/list-row";
import type { IncomeDraft } from "~/components/income/income-form";
import { usePeriod } from "~/components/providers/period-provider";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "~/components/ui/dropdown-menu";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import type { Income } from "~/lib/api-types";
import { civilToday } from "~/lib/civil-date";
import { formatDayLabel } from "~/lib/format";
import { groupByDay } from "~/lib/group-by-day";
import {
  clientLook,
  formatIncomeTitle,
  getIncomeTotals,
  roundToCents,
} from "~/lib/income";
import { cn } from "~/lib/utils";

export type IncomeActions = {
  onEdit: (income: Income) => void;
  onRepeat: (draft: IncomeDraft) => void;
  onDelete: (income: Income) => void;
};

/** Lo que llegó a la cuenta. Es la cifra de cada fila y de cada suma. */
export const netOf = (income: Income) =>
  roundToCents(getIncomeTotals(income).net);

export function IncomeRow({
  income,
  showDate,
  onEdit,
  onRepeat,
  onDelete,
}: IncomeActions & {
  income: Income;
  /** Escribe el día en la fila, para listas que no van agrupadas por día. */
  showDate?: boolean;
}) {
  const { formatAmount, timeZone } = useAppSettings();
  const { today } = usePeriod();
  const { canWrite } = useWorkspace();

  const title = formatIncomeTitle(income);
  const { icon, color } = clientLook(income.client);
  const net = netOf(income);
  const details = [
    income.client && income.client.name !== title ? income.client.name : null,
    income.project,
    showDate
      ? formatDayLabel(civilToday(timeZone, income.date), today, {
          isShort: true,
        })
      : null,
  ].filter(Boolean);

  return (
    <li className={cn(ROW_CLASS, "flex")}>
      <CategoryIcon icon={icon} color={color} size="sm" />

      <div className="min-w-0 flex-1">
        <RowTitle onOpen={canWrite ? () => onEdit(income) : undefined}>
          {title}
        </RowTitle>
        {details.length > 0 ? (
          <p className="text-muted-foreground truncate text-xs">
            {details.join(", ")}
          </p>
        ) : null}
      </div>

      {income.image ? (
        <RowReceipt
          url={income.image}
          label={`Ver factura de ${title}`}
          title={title}
        />
      ) : null}
      <RowAuthor person={income.createdBy} />

      <div className="min-w-20 shrink-0 text-right tabular-nums">
        <p className="text-ui font-medium">{formatAmount(net)}</p>
        {net !== income.amount ? (
          <p className="text-muted-foreground hidden text-xs @lg:block">
            {`${formatAmount(income.amount)} sin impuestos`}
          </p>
        ) : null}
      </div>

      {canWrite ? (
        <RowMenu title={title}>
          <DropdownMenuItem onSelect={() => onEdit(income)}>
            <Pencil />
            Editar
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              const { amount, iva, isr, description, clientId } = income;
              const { kind, project, paymentMethod } = income;
              onRepeat({
                ...{ amount, iva, isr, description, clientId },
                ...{ kind, project, paymentMethod },
              });
            }}
          >
            <Copy />
            Repetir hoy
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => onDelete(income)}
          >
            <Trash2 />
            Eliminar
          </DropdownMenuItem>
        </RowMenu>
      ) : null}
    </li>
  );
}

export function IncomeList({
  incomes,
  ...actions
}: IncomeActions & { incomes: Income[] }) {
  const { formatAmount, timeZone } = useAppSettings();
  const { today } = usePeriod();

  return groupByDay(incomes, timeZone, netOf).map(({ day, rows, total }) => (
    <section key={day} aria-label={formatDayLabel(day, today)}>
      <GroupHeader
        label={formatDayLabel(day, today)}
        total={formatAmount(total)}
      />
      <ul className="divide-y">
        {rows.map((income) => (
          <IncomeRow key={income.id} income={income} {...actions} />
        ))}
      </ul>
    </section>
  ));
}
