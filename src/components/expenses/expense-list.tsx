"use client";

import { Copy, MoreVertical, Pencil, Repeat2, Trash2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { CategoryIcon } from "~/components/common/category-icon";
import { MemberAvatar, personName } from "~/components/common/member-avatar";
import { useExpenseDialog } from "~/components/expenses/expense-dialog-provider";
import { ReceiptViewer } from "~/components/expenses/receipt-viewer";
import { usePeriod } from "~/components/providers/period-provider";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Skeleton } from "~/components/ui/skeleton";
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

/** Fila de gasto. Se abre tocando cualquier parte; las acciones sueltas quedan
 *  por encima de esa zona. */
export function ExpenseRow({ expense, showDate }: ExpenseRowProps) {
  const { formatAmount, timeZone } = useAppSettings();
  const { today } = usePeriod();
  const { canWrite, isShared } = useWorkspace();
  const { openCreate, openEdit, requestDelete } = useExpenseDialog();
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);

  const title = formatExpenseTitle(expense);
  const day = civilToday(timeZone, expense.date);
  const details = [
    hasExpenseDescription(expense) ? expense.category.name : null,
    showDate ? formatDayLabel(day, today, { isShort: true }) : null,
  ].filter(Boolean);

  return (
    <li className="has-[[data-row]:hover]:bg-accent/40 has-[[data-row]:active]:bg-accent/70 relative flex min-h-14 items-center gap-3 px-4 py-2 transition-colors duration-150">
      <CategoryIcon
        icon={expense.category.icon}
        color={expense.category.color}
        size="sm"
      />

      <div className="min-w-0 flex-1">
        {canWrite ? (
          <button
            type="button"
            data-row
            onClick={() => openEdit(expense)}
            className="text-ui focus-visible:after:ring-ring/50 block max-w-full truncate text-left font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-[3px] focus-visible:after:ring-inset"
          >
            <span className="sr-only">Editar </span>
            {title}
          </button>
        ) : (
          <p className="text-ui truncate font-medium">{title}</p>
        )}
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
        <button
          type="button"
          onClick={() => setIsReceiptOpen(true)}
          aria-label={`Ver ticket de ${title}`}
          className="focus-visible:ring-ring/50 relative size-8 shrink-0 overflow-hidden rounded-sm transition-opacity duration-150 outline-none hover:opacity-80 focus-visible:ring-[3px]"
        >
          <Image
            src={expense.image}
            alt=""
            fill
            sizes="32px"
            className="image-outline object-cover"
          />
        </button>
      ) : null}

      {isShared && expense.createdBy ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="relative hidden shrink-0 @md:block">
              <MemberAvatar person={expense.createdBy} className="size-6" />
              <span className="sr-only">
                Lo registró {personName(expense.createdBy)}
              </span>
            </span>
          </TooltipTrigger>
          <TooltipContent>
            Lo registró {personName(expense.createdBy)}
          </TooltipContent>
        </Tooltip>
      ) : null}

      <span className="text-ui min-w-20 shrink-0 text-right font-medium tabular-nums">
        {formatAmount(expense.amount)}
      </span>

      {canWrite ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="text-muted-foreground relative -mr-2 size-8 shrink-0"
              aria-label={`Acciones de ${title}`}
            >
              <MoreVertical className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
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
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}

      <ReceiptViewer
        url={isReceiptOpen ? expense.image : null}
        onClose={() => setIsReceiptOpen(false)}
        title={title}
      />
    </li>
  );
}

export function ExpenseList({ expenses }: { expenses: ExpenseWithCategory[] }) {
  const { formatAmount, timeZone } = useAppSettings();
  const { today } = usePeriod();

  return groupByDay(expenses, timeZone).map(({ day, rows, total }) => (
    <section key={day} aria-label={formatDayLabel(day, today)}>
      <DayHeader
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

/** Lo que ocupa el botón de acciones de una fila. Con este margen, los totales
 *  caen en la misma columna que los montos. */
export const AMOUNT_COLUMN_CLASS = "pr-13";

export function DayHeader({ label, total }: { label: string; total: string }) {
  const { canWrite } = useWorkspace();

  return (
    <header
      className={cn(
        "bg-muted/50 text-muted-foreground flex h-9 items-center justify-between gap-3 border-y px-4 text-xs",
        canWrite && AMOUNT_COLUMN_CLASS,
      )}
    >
      <h3 className="font-medium first-letter:uppercase">{label}</h3>
      <span className="tabular-nums">{total}</span>
    </header>
  );
}

/** Misma forma que las filas reales, para que nada brinque al llegar. */
export function RowsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div aria-hidden className="divide-y">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex min-h-14 items-center gap-3 px-4 py-2">
          <Skeleton className="size-8 rounded-full" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="h-3.5 w-20" />
        </div>
      ))}
    </div>
  );
}
