"use client";

import { Copy, Pencil, Repeat2, Trash2 } from "lucide-react";
import Link from "next/link";

import { CategoryIcon } from "~/components/common/category-icon";
import {
  GroupHeader,
  ROW_CLASS,
  RowAuthor,
  RowMenu,
  RowReceipt,
  RowTitle,
} from "~/components/common/list-row";
import { useExpenseDialog } from "~/components/expenses/expense-dialog-provider";
import { usePeriod } from "~/components/providers/period-provider";
import { Button } from "~/components/ui/button";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "~/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "~/components/ui/tooltip";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import { createHref } from "~/hooks/use-create-param";
import type { ExpenseWithCategory } from "~/lib/api-types";
import { civilToday } from "~/lib/civil-date";
import {
  formatDayLabel,
  formatExpenseTitle,
  hasExpenseDescription,
} from "~/lib/format";
import { groupByDay } from "~/lib/group-by-day";
import { cn } from "~/lib/utils";

type ExpenseRowProps = {
  expense: ExpenseWithCategory;
  /** Escribe el día en la fila, para listas que no van agrupadas por día. */
  showDate?: boolean;
};

export function ExpenseRow({ expense, showDate }: ExpenseRowProps) {
  const { formatAmount, timeZone } = useAppSettings();
  const { today } = usePeriod();
  const { canWrite } = useWorkspace();
  const { openCreate, openEdit, requestDelete } = useExpenseDialog();

  const title = formatExpenseTitle(expense);
  const day = civilToday(timeZone, expense.date);
  const details = [
    hasExpenseDescription(expense) ? expense.category.name : null,
    showDate ? formatDayLabel(day, today, { isShort: true }) : null,
  ].filter(Boolean);

  return (
    <li className={cn(ROW_CLASS, "flex")}>
      <CategoryIcon
        icon={expense.category.icon}
        color={expense.category.color}
        size="sm"
      />

      <div className="min-w-0 flex-1">
        <RowTitle onOpen={canWrite ? () => openEdit(expense) : undefined}>
          {title}
        </RowTitle>
        {details.length > 0 ? (
          <p className="text-muted-foreground truncate text-xs">
            {details.join(", ")}
          </p>
        ) : null}
      </div>

      {expense.chargeOn ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="text-muted-foreground relative shrink-0">
              <Repeat2 className="size-4" />
              <span className="sr-only">Gasto recurrente</span>
            </span>
          </TooltipTrigger>
          <TooltipContent>Gasto recurrente</TooltipContent>
        </Tooltip>
      ) : null}

      {expense.image ? (
        <RowReceipt
          url={expense.image}
          label={`Ver ticket de ${title}`}
          title={title}
        />
      ) : null}
      <RowAuthor person={expense.createdBy} />

      <span className="text-ui min-w-20 shrink-0 text-right font-medium tabular-nums">
        {formatAmount(expense.amount)}
      </span>

      {canWrite ? (
        <RowMenu title={title}>
          <DropdownMenuItem onSelect={() => openEdit(expense)}>
            <Pencil />
            Editar
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              openCreate({
                amount: expense.amount,
                description: expense.description,
                categoryId: expense.categoryId,
              })
            }
          >
            <Copy />
            Repetir hoy
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            {expense.chargeOn ? (
              <Link href="/subscriptions">
                <Repeat2 />
                Ver suscripción
              </Link>
            ) : (
              <Link
                href={createHref("/subscriptions", {
                  nombre: title,
                  monto: String(expense.amount),
                  categoria: expense.categoryId,
                  dia: day,
                })}
              >
                <Repeat2 />
                Volver recurrente
              </Link>
            )}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => requestDelete(expense)}
          >
            <Trash2 />
            Eliminar
          </DropdownMenuItem>
        </RowMenu>
      ) : null}
    </li>
  );
}

export function ExpenseList({ expenses }: { expenses: ExpenseWithCategory[] }) {
  const { formatAmount, timeZone } = useAppSettings();
  const { today } = usePeriod();

  return groupByDay(expenses, timeZone).map(({ day, rows, total }) => (
    <section key={day} aria-label={formatDayLabel(day, today)}>
      <GroupHeader
        label={formatDayLabel(day, today)}
        total={formatAmount(total)}
      />
      <ul className="divide-y">
        {rows.map((expense) => (
          <ExpenseRow key={expense.id} expense={expense} />
        ))}
      </ul>
    </section>
  ));
}
