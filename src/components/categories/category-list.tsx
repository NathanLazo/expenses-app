"use client";

import { Pencil, Receipt, Trash2 } from "lucide-react";
import Link from "next/link";

import { Bullet } from "~/components/charts/bullet";
import { CategoryIcon } from "~/components/common/category-icon";
import type { LimitFields } from "~/components/categories/use-limit-editing";
import { InfoHint } from "~/components/common/info-hint";
import {
  ROW_CLASS,
  RowMenu,
  RowsSkeleton,
  RowTitle,
} from "~/components/common/list-row";
import { MoneyInput } from "~/components/forms/money-input";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "~/components/ui/dropdown-menu";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import { amountToText } from "~/lib/amount";
import type { CategoryWithStats } from "~/lib/api-types";
import { roundToCents } from "~/lib/income";
import { summarizeLimits } from "~/lib/reports";
import { cn } from "~/lib/utils";

/** Las columnas son de la tabla, no de cada fila: miden lo que su cifra más
 *  larga y todas las filas quedan alineadas. La primera y la última incluyen el
 *  relleno de la fila. */
const TABLE_CLASS =
  "@3xl:grid @3xl:grid-cols-[3rem_minmax(0,11rem)_minmax(0,1fr)_minmax(7rem,auto)_minmax(8.5rem,auto)_minmax(9rem,auto)_2.5rem] @3xl:gap-x-4 @5xl:grid-cols-[3rem_minmax(0,11rem)_minmax(0,1fr)_minmax(7rem,auto)_minmax(7rem,auto)_minmax(8.5rem,auto)_minmax(9rem,auto)_2.5rem]";

/** Angosta: icono, nombre, gastado y acciones, con la barra debajo. Ancha: cada
 *  dato en su columna, y el límite se escribe ahí mismo. */
const COLUMNS =
  "grid grid-cols-[2rem_minmax(0,1fr)_auto_1.5rem] gap-x-3 px-4 @3xl:col-span-full @3xl:grid-cols-subgrid @3xl:gap-x-4";

export type CategoryActions = {
  onEdit: (category: CategoryWithStats) => void;
  onDelete: (category: CategoryWithStats) => void;
  limits?: LimitFields;
};

export function CategoryList({
  categories,
  averages,
  activeId,
  ...actions
}: {
  /** `null` mientras cargan. */
  categories: CategoryWithStats[] | null;
  /** Lo que se gasta en un periodo normal, por categoría. */
  averages: ReadonlyMap<string, number>;
  /** La que se señala en la barra del reparto. */
  activeId: string | null;
} & CategoryActions) {
  return (
    <div
      role="table"
      aria-label="Categorías"
      aria-busy={!categories}
      className={TABLE_CLASS}
    >
      <div
        role="row"
        className={cn(
          COLUMNS,
          "bg-muted/50 text-muted-foreground hidden h-9 items-center border-b text-xs font-medium @3xl:grid",
        )}
      >
        <span role="columnheader" className="col-span-2">
          Categoría
        </span>
        <span role="presentation" />
        <span role="columnheader" className="text-right">
          Gastado
        </span>
        <span
          role="columnheader"
          className="hidden items-center justify-end gap-0.5 @5xl:flex"
        >
          <InfoHint
            label="el promedio"
            source="Periodos cerrados de los últimos seis."
          >
            Lo que gastas en un periodo normal. Sirve para poner un límite que
            puedas cumplir.
          </InfoHint>
          Promedio
        </span>
        <span role="columnheader" className="pr-3 text-right">
          Límite
        </span>
        <span role="columnheader" className="text-right">
          Diferencia
        </span>
        <span role="presentation" />
      </div>

      {categories ? (
        <CategoryRows
          categories={categories}
          averages={averages}
          activeId={activeId}
          {...actions}
        />
      ) : (
        <div className="@3xl:col-span-full">
          <RowsSkeleton rows={8} />
        </div>
      )}
    </div>
  );
}

function CategoryRows({
  categories,
  averages,
  activeId,
  ...actions
}: {
  categories: CategoryWithStats[];
  averages: ReadonlyMap<string, number>;
  activeId: string | null;
} & CategoryActions) {
  const { formatAmount } = useAppSettings();
  const { assigned, spent } = summarizeLimits(categories);
  const scale = Math.max(
    ...categories.map((category) =>
      Math.max(category.spent, category.budget ?? 0),
    ),
    1,
  );

  return (
    <>
      <div className="divide-y @3xl:col-span-full @3xl:grid @3xl:grid-cols-subgrid">
        {categories.map((category) => (
          <CategoryRow
            key={category.id}
            category={category}
            average={averages.get(category.id) ?? 0}
            scale={scale}
            isActive={category.id === activeId}
            {...actions}
          />
        ))}
      </div>

      <div
        role="row"
        className={cn(
          COLUMNS,
          "text-ui min-h-11 items-center border-t font-medium",
        )}
      >
        <span
          role="cell"
          className="text-muted-foreground col-span-2 font-normal"
        >
          {categories.length === 1
            ? "1 categoría"
            : `${categories.length} categorías`}
        </span>
        <span role="presentation" className="hidden @3xl:block" />
        <span role="cell" className="text-right tabular-nums">
          {formatAmount(roundToCents(spent.limited + spent.unlimited))}
        </span>
        <span
          role="cell"
          className="text-muted-foreground hidden text-right font-normal tabular-nums @5xl:block"
        >
          {formatAmount(
            roundToCents([...averages.values()].reduce((a, b) => a + b, 0)),
          )}
        </span>
        <span
          role="cell"
          // La suma es el número más largo de la columna: con el mismo relleno que
          // el campo, cualquier límite cabe entero en el suyo.
          className="hidden pr-3 pl-8 text-right tabular-nums @3xl:block"
        >
          {formatAmount(assigned)}
        </span>
      </div>
    </>
  );
}

function CategoryRow({
  category,
  average,
  scale,
  isActive,
  onEdit,
  onDelete,
  limits,
}: {
  category: CategoryWithStats;
  average: number;
  scale: number;
  isActive: boolean;
} & CategoryActions) {
  const { formatAmount } = useAppSettings();
  const formatShort = useShortAmount();
  const { canWrite } = useWorkspace();
  const { id, name, description, icon, color, spent, spentCount, budget } =
    category;

  return (
    <div
      role="row"
      className={cn(
        ROW_CLASS,
        COLUMNS,
        "gap-y-2 py-3 @3xl:py-2",
        isActive && "bg-accent/40",
      )}
    >
      <CategoryIcon
        icon={icon}
        color={color}
        size="sm"
        className="row-span-3 self-start @3xl:row-span-1 @3xl:self-center"
      />
      <div role="rowheader" className="min-w-0">
        <RowTitle onOpen={canWrite ? () => onEdit(category) : undefined}>
          {name}
        </RowTitle>
        <p className="text-muted-foreground hidden truncate text-xs tabular-nums @3xl:block">
          {spentCount === 1 ? "1 gasto" : `${spentCount} gastos`}
          {description ? ` · ${description}` : null}
        </p>
      </div>

      <div
        role="presentation"
        className="order-last col-span-2 col-start-2 @3xl:order-none @3xl:col-auto"
      >
        <Bullet
          value={spent}
          reference={budget}
          isLimit
          scale={scale}
          color={color}
        />
      </div>

      <div
        role="cell"
        className="order-last col-span-2 col-start-2 flex flex-wrap justify-between gap-x-2 text-xs whitespace-nowrap @3xl:hidden"
      >
        <span className="text-muted-foreground tabular-nums">
          {budget === null ? "Sin límite" : `Límite ${formatShort(budget)}`}
        </span>
        <Difference isShort category={category} />
      </div>

      <div role="cell" className="text-ui text-right font-medium tabular-nums">
        {formatAmount(spent)}
      </div>

      <div
        role="cell"
        className="text-ui text-muted-foreground hidden text-right tabular-nums @5xl:block"
      >
        {average > 0 ? formatAmount(average) : null}
      </div>

      {canWrite && limits ? (
        <LimitCells category={category} limits={limits} />
      ) : (
        <>
          <div
            role="cell"
            className="text-ui hidden pr-3 text-right tabular-nums @3xl:block"
          >
            {budget === null ? (
              <span className="text-muted-foreground">Sin límite</span>
            ) : (
              formatAmount(budget)
            )}
          </div>
          <div role="cell" className="hidden text-right @3xl:block">
            <Difference category={category} className="text-ui" />
          </div>
        </>
      )}

      <div
        role="cell"
        className="row-span-3 self-start @3xl:row-span-1 @3xl:self-center"
      >
        <RowMenu title={name}>
          {canWrite ? (
            <DropdownMenuItem onSelect={() => onEdit(category)}>
              <Pencil />
              Editar
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem asChild>
            <Link href={`/expenses?categoria=${id}`}>
              <Receipt />
              Ver gastos
            </Link>
          </DropdownMenuItem>
          {canWrite ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => onDelete(category)}
              >
                <Trash2 />
                Eliminar
              </DropdownMenuItem>
            </>
          ) : null}
        </RowMenu>
      </div>
    </div>
  );
}

/** Campo del límite y lo que queda. El problema, si lo hay, ocupa el lugar de la
 *  diferencia: la fila no cambia de alto. */
function LimitCells({
  category,
  limits: { editing, start, change, cancel, validate, commit },
}: {
  category: CategoryWithStats;
  limits: LimitFields;
}) {
  const { currency } = useAppSettings();
  const { id, name, budget } = category;
  const { text, error } = editing?.id === id ? editing : {};
  const errorId = `limite-${id}`;

  return (
    <>
      <div role="cell" className="relative hidden @3xl:block">
        <MoneyInput
          aria-label={`Límite de ${name}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          data-limit
          placeholder="Sin límite"
          className="h-8 pr-3 [&_input]:w-0 [&_input]:grow [&_input]:text-right"
          value={text ?? amountToText(budget, currency)}
          onValueChange={(next) => change(id, next)}
          onFocus={() => start(id)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Escape") cancel(id);
            if (event.key === "Enter" && validate()) {
              focusNextLimit(event.currentTarget);
            }
          }}
        />
      </div>
      <div role="cell" className="hidden text-right @3xl:block">
        {error ? (
          <span id={errorId} role="alert" className="text-destructive text-xs">
            {error}
          </span>
        ) : (
          <Difference category={category} className="text-ui" />
        )}
      </div>
    </>
  );
}

/** Con Enter se llenan todos los límites de corrido, como en una hoja de
 *  cálculo. */
function focusNextLimit(current: HTMLInputElement) {
  const fields = Array.from(
    current
      .closest('[role="table"]')
      ?.querySelectorAll<HTMLInputElement>("[data-limit]") ?? [],
  );
  const next = fields[fields.indexOf(current) + 1];
  if (!next) return current.blur();
  next.focus();
  next.select();
}

/** En una columna angosta, un dato de apoyo de seis cifras se abrevia: el exacto
 *  está al abrir la categoría. */
function useShortAmount() {
  const { formatAmount, formatCompactAmount } = useAppSettings();
  return (amount: number) =>
    amount < 100_000 ? formatAmount(amount) : formatCompactAmount(amount);
}

function Difference({
  category: { budget, spent },
  isShort,
  className,
}: {
  category: CategoryWithStats;
  isShort?: boolean;
  className?: string;
}) {
  const { formatAmount } = useAppSettings();
  const formatShort = useShortAmount();
  if (budget === null) return null;

  const format = isShort ? formatShort : formatAmount;
  const left = roundToCents(budget - spent);
  return (
    <span
      className={cn(
        "tabular-nums",
        left < 0 ? "text-destructive font-medium" : "text-muted-foreground",
        className,
      )}
    >
      {left < 0
        ? `${format(-left)} de más`
        : left === 0
          ? "Justo en el límite"
          : `Quedan ${format(left)}`}
    </span>
  );
}
