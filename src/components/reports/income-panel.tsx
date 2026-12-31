"use client";

import { Users } from "lucide-react";
import Link from "next/link";

import { BarRow } from "~/components/charts/bar-row";
import { EmptyState } from "~/components/common/empty-state";
import { InfoHint } from "~/components/common/info-hint";
import { Panel } from "~/components/common/panel";
import { RowsSkeleton } from "~/components/common/list-row";
import { Button } from "~/components/ui/button";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import { createHref } from "~/hooks/use-create-param";
import { formatPercent } from "~/lib/format";
import { clientLook, NO_CLIENT } from "~/lib/income";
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
          {clients.map(({ clientId, count, net, share, ...client }) => (
            <BarRow
              key={clientId ?? NO_CLIENT}
              {...clientLook(client)}
              detail={count === 1 ? "1 ingreso" : `${count} ingresos`}
              value={net}
              scale={scale}
              amount={formatAmount(net)}
              note={formatPercent(share)}
              href={`/income?cliente=${clientId ?? NO_CLIENT}`}
            />
          ))}
        </ul>
      )}
    </Panel>
  );
}
