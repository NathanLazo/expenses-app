"use client";

import { Users } from "lucide-react";
import Link from "next/link";

import { Bullet } from "~/components/charts/bullet";
import { CategoryIcon } from "~/components/common/category-icon";
import { EmptyState } from "~/components/common/empty-state";
import { InfoHint } from "~/components/common/info-hint";
import { Panel } from "~/components/common/panel";
import { RowsSkeleton } from "~/components/expenses/expense-list";
import { Button } from "~/components/ui/button";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import { createHref } from "~/hooks/use-create-param";
import { formatPercent } from "~/lib/format";
import type { RouterOutputs } from "~/trpc/react";

type IncomeByClient = NonNullable<
  RouterOutputs["useAnalytics"]["getIncomeByClient"]["result"]
>;

/** De quién vino el dinero, de mayor a menor. */
export function IncomePanel({
  income,
  where,
}: {
  /** `null` mientras carga. */
  income: IncomeByClient | null;
  /** "en diciembre" */
  where: string;
}) {
  const { formatAmount } = useAppSettings();
  const { canWrite } = useWorkspace();
  const clients = income?.clients ?? [];
  const scale = Math.max(...clients.map(({ net }) => net), 1);

  return (
    <Panel
      title="De dónde vino el dinero"
      hint={
        <InfoHint
          label="el ingreso por cliente"
          source="Ingresos del periodo agrupados por cliente."
        >
          Es el neto: el monto más IVA, menos el ISR retenido.
        </InfoHint>
      }
      footer={
        income && clients.length > 0 ? (
          <>
            <span>
              {income.totals.count === 1
                ? "1 ingreso"
                : `${income.totals.count} ingresos`}
            </span>
            <span className="text-foreground ml-auto font-medium tabular-nums">
              {formatAmount(income.totals.net)}
            </span>
          </>
        ) : null
      }
    >
      {!income ? (
        <RowsSkeleton rows={3} />
      ) : clients.length === 0 ? (
        <EmptyState
          icon={Users}
          title={`Sin ingresos ${where}`}
          description="Al registrar uno verás aquí de qué cliente vino cada peso."
          action={
            canWrite ? (
              <Button asChild size="sm" variant="outline">
                <Link href={createHref("/income")}>Registrar ingreso</Link>
              </Button>
            ) : null
          }
        />
      ) : (
        <ul>
          {clients.map(({ clientId, name, icon, color, count, net, share }) => (
            <li key={clientId ?? "sin-cliente"}>
              <Link
                href={`/income?cliente=${clientId ?? "ninguno"}`}
                className="hover:bg-accent/50 focus-visible:ring-ring/50 grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2 transition-colors duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
              >
                <CategoryIcon
                  icon={icon ?? name.slice(0, 1)}
                  color={color ?? "#8e8ea0"}
                  size="sm"
                />
                <span className="min-w-0 space-y-1.5">
                  <span className="text-ui block truncate font-medium">
                    {name}
                    <span className="text-muted-foreground font-normal">
                      {count === 1 ? " 1 ingreso" : ` ${count} ingresos`}
                    </span>
                  </span>
                  <Bullet
                    value={net}
                    scale={scale}
                    color={color ?? "var(--chart-3)"}
                  />
                </span>
                <span className="text-right tabular-nums">
                  <span className="text-ui block font-medium">
                    {formatAmount(net)}
                  </span>
                  <span className="text-muted-foreground block text-xs">
                    {formatPercent(share)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
