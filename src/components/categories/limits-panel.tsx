"use client";

import { AllocationBar } from "~/components/charts/allocation-bar";
import { HeroPanel } from "~/components/common/hero-panel";
import { InfoHint } from "~/components/common/info-hint";
import { MoneyFigure } from "~/components/common/money";
import { Stat } from "~/components/common/stat";
import { TextLink } from "~/components/common/text-link";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import type { CategoryWithStats } from "~/lib/api-types";
import { roundToCents } from "~/lib/income";
import { summarizeLimits } from "~/lib/reports";
import { listNames } from "~/lib/text";

/**
 * Cómo se reparte el presupuesto entre las categorías. Mientras se escribe un
 * límite, la barra y la cifra lo siguen.
 */
export function LimitsPanel({
  categories,
  hoveredId,
  editingId,
  onHover,
}: {
  /** `null` mientras cargan. */
  categories: CategoryWithStats[] | null;
  hoveredId: string | null;
  editingId: string | null;
  onHover: (id: string | null) => void;
}) {
  const { monthlyBudget, formatAmount, formatPercent } = useAppSettings();

  const isLoading = categories === null;
  const { limited, assigned, over, unlimited, spent } = summarizeLimits(
    categories ?? [],
  );
  const parts = limited.map(({ id, name, icon, color, limit }) => ({
    ...{ id, name, icon, color },
    amount: limit,
  }));
  const hovered = parts.find(({ id }) => id === hoveredId);
  const figure = hovered
    ? {
        title: `Límite de ${hovered.name}`,
        value: hovered.amount,
        note: `${formatPercent((hovered.amount / (monthlyBudget ?? assigned)) * 100)} ${monthlyBudget ? "del presupuesto" : "de lo repartido"}`,
      }
    : describe({
        assigned,
        count: limited.length,
        monthlyBudget,
        formatAmount,
      });

  return (
    <HeroPanel
      isWide
      label="Reparto del presupuesto"
      title={figure.title}
      hint={
        <InfoHint
          label="el reparto"
          source="Límites de tus categorías y presupuesto del periodo."
        >
          Es el presupuesto del periodo menos la suma de los límites. Los
          límites son los mismos en todos los periodos.
        </InfoHint>
      }
      value={isLoading ? null : figure.value}
      peers={parts.map(({ amount }) => amount)}
      note={
        <p className="text-muted-foreground text-ui tabular-nums">
          {figure.note ?? <BudgetHint hasLimits={limited.length > 0} />}
        </p>
      }
      stats={
        <>
          <Stat
            label="Gastado contra límites"
            isLoading={isLoading}
            value={<MoneyFigure value={spent.limited} />}
            note={
              assigned > 0
                ? `${formatPercent((spent.limited / assigned) * 100)} de lo repartido`
                : "Todavía no hay límites"
            }
          />
          <Stat
            label="Pasaron su límite"
            isLoading={isLoading}
            value={
              over.length === 0
                ? "Ninguna"
                : over.length === 1
                  ? "1 categoría"
                  : `${over.length} categorías`
            }
            note={
              over.length > 0
                ? listNames(over.map(({ name }) => name))
                : undefined
            }
          />
          <Stat
            label="Gastado sin límite"
            isLoading={isLoading}
            value={<MoneyFigure value={spent.unlimited} />}
            note={
              unlimited.length > 0
                ? listNames(unlimited.map(({ name }) => name))
                : "Todas tienen límite"
            }
          />
        </>
      }
    >
      <div className="px-2">
        <AllocationBar
          parts={parts}
          total={monthlyBudget}
          activeId={hoveredId ?? editingId}
          onActiveChange={onHover}
        />
      </div>
    </HeroPanel>
  );
}

function describe({
  assigned,
  count,
  monthlyBudget,
  formatAmount,
}: {
  assigned: number;
  count: number;
  monthlyBudget: number | null;
  formatAmount: (amount: number) => string;
}) {
  if (!monthlyBudget) {
    return { title: "Suma de límites", value: assigned, note: null };
  }

  const left = roundToCents(monthlyBudget - assigned);
  return left < 0
    ? {
        title: "Repartido de más",
        value: -left,
        note: `Tus límites suman ${formatAmount(assigned)} y el presupuesto es de ${formatAmount(monthlyBudget)}`,
      }
    : {
        title: "Sin repartir",
        value: left,
        note:
          count === 0
            ? "Es todo tu presupuesto. Pon un límite a una categoría para empezar."
            : `Repartiste ${formatAmount(assigned)} de ${formatAmount(monthlyBudget)}`,
      };
}

/** Sin presupuesto no hay contra qué comparar los límites. */
function BudgetHint({ hasLimits }: { hasLimits: boolean }) {
  const { canManage } = useWorkspace();

  if (canManage) {
    return (
      <>
        <TextLink href="/settings">Definir presupuesto</TextLink> para ver
        cuánto falta por repartir.
      </>
    );
  }
  return hasLimits
    ? "El espacio todavía no tiene un presupuesto."
    : "Pon un límite a una categoría para empezar.";
}
