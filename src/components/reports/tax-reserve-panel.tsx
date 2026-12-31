"use client";

import { MoneyFigure } from "~/components/common/money";
import { Panel } from "~/components/common/panel";
import { useAppSettings } from "~/hooks/use-app-settings";
import type { RouterOutputs } from "~/trpc/react";

type TaxReserve = NonNullable<
  RouterOutputs["useAnalytics"]["getTaxReserve"]["result"]
>;

export const TaxReservePanel = ({ reserve }: { reserve: TaxReserve }) => (
  <Panel title="Apartado de IVA">
    <TaxReserveFigures reserve={reserve} />
  </Panel>
);

/**
 * Cuánto de lo cobrado no es tuyo. Las salvedades vienen del servidor y se
 * muestran siempre: son lo que impide leer la cifra como un monto a declarar.
 */
export function TaxReserveFigures({
  reserve,
}: {
  reserve: Pick<
    TaxReserve,
    | "reservaSugerida"
    | "ivaTrasladadoCobrado"
    | "ivaAcreditableCapturado"
    | "isrRetenido"
    | "coverage"
    | "disclaimers"
  >;
}) {
  const { formatAmount } = useAppSettings();
  const { coverage } = reserve;

  return (
    <div className="grid @3xl:grid-cols-2">
      <div className="px-4 pb-4">
        <p className="text-muted-foreground text-ui">Aparta para IVA</p>
        <p className="text-figure font-medium">
          <MoneyFigure value={reserve.reservaSugerida} />
        </p>

        <dl className="text-ui mt-4 space-y-1.5 tabular-nums">
          <Line
            label="IVA que cobraste"
            value={formatAmount(reserve.ivaTrasladadoCobrado)}
          />
          <Line
            label="IVA de tus gastos"
            value={`-${formatAmount(reserve.ivaAcreditableCapturado)}`}
          />
          <Line
            label="ISR que ya te retuvieron"
            value={formatAmount(reserve.isrRetenido)}
            className="border-t pt-1.5"
          />
        </dl>

        <p className="text-muted-foreground mt-2 text-xs tabular-nums">
          {`${coverage.expensesConIvaCapturado} de ${coverage.expensesInRange} gastos tienen IVA capturado.`}
        </p>
      </div>

      <ul className="text-muted-foreground space-y-2 border-t px-4 py-3 text-xs text-pretty @3xl:border-t-0 @3xl:border-l @3xl:pt-0.5">
        {reserve.disclaimers.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

function Line({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-4">
        <dt className="text-muted-foreground">{label}</dt>
        <dd>{value}</dd>
      </div>
    </div>
  );
}
