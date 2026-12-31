"use client";

import { ArrowDownRight, ArrowUpRight, Tags } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Bullet } from "~/components/charts/bullet";
import { CategoryIcon } from "~/components/common/category-icon";
import { EmptyState } from "~/components/common/empty-state";
import { InfoHint } from "~/components/common/info-hint";
import { Panel } from "~/components/common/panel";
import { RowsSkeleton } from "~/components/common/list-row";
import { SegmentedControl } from "~/components/common/segmented-control";
import { TextLink } from "~/components/common/text-link";
import type { usePeriod } from "~/components/providers/period-provider";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import { inPeriod, MONTH_NAMES } from "~/lib/format";
import { roundToCents } from "~/lib/income";
import {
  type Benchmark,
  type CategoryRow,
  compareCategories,
} from "~/lib/reports";
import { cn } from "~/lib/utils";
import type { RouterOutputs } from "~/trpc/react";

type Overview = NonNullable<
  RouterOutputs["useAnalytics"]["getOverview"]["result"]
>;

/** Las columnas son de la tabla, no de cada fila: miden lo que su cifra más
 *  larga y todas las filas quedan alineadas. La primera y la última incluyen el
 *  relleno de la fila. */
const TABLE_CLASS =
  "@3xl:grid @3xl:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_minmax(7rem,auto)_minmax(8rem,auto)_minmax(10rem,auto)] @3xl:gap-x-4";

/** En una columna angosta: nombre e importe, barra, referencia y diferencia. */
const ROW_CLASS =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 @3xl:col-span-full @3xl:grid-cols-subgrid";

/**
 * Todas las categorías contra su límite o contra el periodo anterior. Las
 * barras comparten escala; al cambiar de comparación sólo se mueve la marca.
 */
export function CategoryPanel({
  overview,
  period,
}: {
  /** `null` mientras carga. */
  overview: Overview | null;
  period: ReturnType<typeof usePeriod>;
}) {
  const { cycleStartDay, formatAmount } = useAppSettings();
  const { canWrite } = useWorkspace();

  const categories = overview?.categories ?? [];
  const hasLimits = categories.some(({ budget }) => budget !== null);
  const [chosen, setChosen] = useState<Benchmark | null>(null);
  const benchmark = chosen ?? (hasLimits || !overview ? "limit" : "previous");

  const rows = compareCategories(categories, benchmark);
  const total = roundToCents(rows.reduce((sum, row) => sum + row.total, 0));
  const previousTotal = roundToCents(
    categories.reduce((sum, row) => sum + row.previousTotal, 0),
  );
  // Una sola escala para las dos comparaciones: así las barras no se mueven al
  // cambiar de una a otra.
  const scale = Math.max(
    ...categories.map(({ total: spent, budget, previousTotal: before }) =>
      Math.max(spent, budget ?? 0, before),
    ),
    1,
  );

  const isMonth = cycleStartDay === 1;
  const previousName = isMonth
    ? (MONTH_NAMES[period.previous.month] ?? "")
    : "Anterior";
  const isOpen = period.isCurrentPeriod;
  const referenceName =
    benchmark === "limit"
      ? "Límite"
      : isOpen
        ? `${isMonth ? previousName.slice(0, 3) : "Ant."} a la fecha`
        : previousName;

  return (
    <Panel
      title="Por categoría"
      hint={
        <InfoHint
          label="la comparación por categoría"
          source="Gastos del periodo agrupados por categoría."
        >
          Todas las barras usan la misma escala. La marca vertical es el límite
          de la categoría o lo que se gastó en el periodo anterior
          {isOpen ? " hasta el mismo día" : ""}.
        </InfoHint>
      }
      actions={
        <SegmentedControl
          label="Comparar contra"
          options={[
            { value: "limit", label: "Límite" },
            {
              value: "previous",
              label: isMonth ? previousName.slice(0, 3) : previousName,
            },
          ]}
          value={benchmark}
          onValueChange={setChosen}
        />
      }
      footer={
        overview && rows.length > 0 ? (
          <Summary rows={rows} benchmark={benchmark} canWrite={canWrite} />
        ) : null
      }
    >
      {!overview ? (
        <RowsSkeleton rows={6} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Tags}
          title={`Sin gastos ${inPeriod(period.month, cycleStartDay)}`}
          description="Cuando registres alguno verás aquí en qué categorías se fue."
        />
      ) : (
        <div
          role="table"
          aria-label="Gasto por categoría"
          className={TABLE_CLASS}
        >
          <div
            role="row"
            className={cn(
              ROW_CLASS,
              "bg-muted/50 text-muted-foreground hidden h-9 border-y text-xs font-medium @3xl:grid",
            )}
          >
            <span role="columnheader">Categoría</span>
            <span role="presentation" />
            <span role="columnheader" className="text-right">
              Gastado
            </span>
            <span role="columnheader" className="text-right">
              {referenceName}
            </span>
            <span role="columnheader" className="text-right">
              Diferencia
            </span>
          </div>

          <div className="divide-y border-t @3xl:col-span-full @3xl:grid @3xl:grid-cols-subgrid @3xl:border-t-0">
            {rows.map((row) => (
              <Row
                key={row.id}
                row={row}
                share={total > 0 ? (row.total / total) * 100 : 0}
                scale={scale}
                benchmark={benchmark}
                referenceName={referenceName}
              />
            ))}
          </div>

          <div
            role="row"
            className={cn(ROW_CLASS, "text-ui min-h-11 border-t font-medium")}
          >
            <span role="cell">Total</span>
            <span role="presentation" className="hidden @3xl:block" />
            <span role="cell" className="text-right tabular-nums">
              {formatAmount(total)}
            </span>
            {benchmark === "previous" ? (
              <>
                <span
                  role="cell"
                  className="text-muted-foreground @3xl:text-ui text-xs font-normal tabular-nums @3xl:text-right"
                >
                  <span className="@3xl:hidden">{referenceName}: </span>
                  {formatAmount(previousTotal)}
                </span>
                <Change difference={roundToCents(total - previousTotal)} />
              </>
            ) : null}
          </div>
        </div>
      )}
    </Panel>
  );
}

function Row({
  row,
  share,
  scale,
  benchmark,
  referenceName,
}: {
  row: CategoryRow;
  share: number;
  scale: number;
  benchmark: Benchmark;
  referenceName: string;
}) {
  const { formatAmount, formatPercent } = useAppSettings();
  const { id, name, icon, color, total, count, reference, difference } = row;

  return (
    <div
      role="row"
      className={cn(
        ROW_CLASS,
        "has-[a:active]:bg-accent/70 hover:bg-accent/40 relative gap-y-2 py-3 transition-colors duration-150 @3xl:min-h-14 @3xl:py-2",
      )}
    >
      <div role="rowheader" className="flex min-w-0 items-center gap-3">
        <CategoryIcon icon={icon} color={color} size="sm" />
        <div className="min-w-0">
          <Link
            href={`/expenses?categoria=${id}`}
            className="text-ui after:focus-visible:ring-ring/50 block truncate font-medium outline-none after:absolute after:inset-0 after:focus-visible:ring-[3px] after:focus-visible:ring-inset"
          >
            {name}
          </Link>
          <p className="text-muted-foreground text-xs tabular-nums">
            {count === 1 ? "1 gasto" : `${count} gastos`}
            {share > 0 ? `, ${formatPercent(share)}` : null}
          </p>
        </div>
      </div>

      <div
        role="presentation"
        className="order-1 col-span-2 @3xl:order-none @3xl:col-span-1"
      >
        <Bullet
          value={total}
          reference={reference}
          isLimit={benchmark === "limit"}
          scale={scale}
          color={color}
        />
      </div>

      <div role="cell" className="text-ui text-right font-medium tabular-nums">
        {formatAmount(total)}
      </div>

      <div
        role="cell"
        className="text-muted-foreground @3xl:text-ui order-2 text-xs tabular-nums @3xl:order-none @3xl:text-right"
      >
        {reference === null ? (
          "Sin límite"
        ) : (
          <>
            <span className="@3xl:hidden">{referenceName}: </span>
            {formatAmount(reference)}
          </>
        )}
      </div>

      {benchmark === "previous" ? (
        <Change
          difference={difference ?? 0}
          isNew={reference === 0}
          className="order-3 @3xl:order-none"
        />
      ) : (
        <div
          role="cell"
          className={cn(
            "@3xl:text-ui order-3 text-right text-xs tabular-nums @3xl:order-none",
            (difference ?? 0) > 0
              ? "text-destructive font-medium"
              : "text-muted-foreground",
          )}
        >
          {difference === null
            ? null
            : difference > 0
              ? `${formatAmount(difference)} de más`
              : difference === 0
                ? "Justo en el límite"
                : `Quedan ${formatAmount(-difference)}`}
        </div>
      )}
    </div>
  );
}

/** Cuánto subió o bajó. En un gasto, bajar es la buena noticia. */
function Change({
  difference,
  isNew,
  className,
}: {
  difference: number;
  isNew?: boolean;
  className?: string;
}) {
  const { formatAmount } = useAppSettings();
  const Icon = difference > 0 ? ArrowUpRight : ArrowDownRight;

  return (
    <div
      role="cell"
      className={cn(
        "@3xl:text-ui flex items-center justify-end gap-1 text-xs tabular-nums",
        difference === 0 && "text-muted-foreground",
        className,
      )}
    >
      {difference === 0 ? (
        "Igual"
      ) : (
        <>
          <Icon
            aria-hidden
            className={cn(
              "size-3.5 shrink-0",
              difference > 0 ? "text-destructive" : "text-success",
            )}
          />
          {isNew
            ? "Sin gasto antes"
            : `${formatAmount(Math.abs(difference))} ${difference > 0 ? "más" : "menos"}`}
        </>
      )}
    </div>
  );
}

function Summary({
  rows,
  benchmark,
  canWrite,
}: {
  rows: CategoryRow[];
  benchmark: Benchmark;
  canWrite: boolean;
}) {
  const { formatAmount } = useAppSettings();

  if (benchmark === "previous") {
    const highest = rows.reduce<CategoryRow | null>(
      (max, row) =>
        (row.difference ?? 0) > (max?.difference ?? 0) ? row : max,
      null,
    );
    return (
      <span className="tabular-nums">
        {highest
          ? `Lo que más subió: ${highest.name}, ${formatAmount(highest.difference ?? 0)} más`
          : "Ninguna categoría subió"}
      </span>
    );
  }

  const limited = rows.filter(({ budget }) => budget !== null);
  if (limited.length === 0) {
    return (
      <>
        <span>Ninguna categoría tiene límite.</span>
        {canWrite ? (
          <TextLink href="/categories">Definir límites</TextLink>
        ) : null}
      </>
    );
  }

  const over = limited.filter(({ difference }) => (difference ?? 0) > 0);
  const excess = roundToCents(
    over.reduce((sum, { difference }) => sum + (difference ?? 0), 0),
  );
  const left = roundToCents(
    limited.reduce(
      (sum, { difference }) => sum + Math.max(-(difference ?? 0), 0),
      0,
    ),
  );

  return (
    <>
      <span className="tabular-nums">
        {over.length === 0
          ? "Ninguna pasó su límite"
          : over.length === 1
            ? `1 categoría pasó su límite por ${formatAmount(excess)}`
            : `${over.length} categorías pasaron su límite por ${formatAmount(excess)}`}
      </span>
      {left > 0 ? (
        <span className="tabular-nums @2xl:ml-auto">
          {`Quedan ${formatAmount(left)} en las demás`}
        </span>
      ) : null}
    </>
  );
}
