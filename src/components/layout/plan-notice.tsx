"use client";

import Link from "next/link";

import { usePeriod } from "~/components/providers/period-provider";
import { Button } from "~/components/ui/button";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import { civilDaysBetween, civilToday } from "~/lib/civil-date";
import { TRIAL_DAYS } from "~/lib/plan";

function remaining(days: number) {
  if (days <= 0) return "Tu prueba termina hoy";
  return days === 1
    ? "Te queda 1 día de prueba"
    : `Te quedan ${days} días de prueba`;
}

/** Cuánto falta para que termine la prueba. Sólo le aparece a quien paga. */
export function PlanNotice() {
  const { workspace, isOwner } = useWorkspace();
  const { today } = usePeriod();
  const { timeZone } = useAppSettings();
  const { reason, trialEndsAt } = workspace.access;

  if (!isOwner || (reason !== "TRIAL" && reason !== "EXPIRED")) return null;

  const days =
    reason === "TRIAL" && trialEndsAt
      ? civilDaysBetween(today, civilToday(timeZone, trialEndsAt))
      : 0;
  const isOver = reason === "EXPIRED";

  return (
    <div className="border-sidebar-border space-y-3 rounded-lg border p-3 group-data-[collapsible=icon]:hidden">
      <div className="space-y-2">
        <p className="text-ui font-medium">
          {isOver ? "Tu prueba terminó" : remaining(days)}
        </p>
        <div aria-hidden className="bg-track h-1 overflow-hidden rounded-full">
          <div
            className="bg-primary h-full origin-left rounded-full"
            style={{
              transform: `scaleX(${isOver ? 1 : 1 - Math.min(days / TRIAL_DAYS, 1)})`,
            }}
          />
        </div>
      </div>
      <Button
        asChild
        size="sm"
        variant={isOver ? "default" : "outline"}
        className="w-full"
      >
        <Link href="/settings/billing">
          {isOver ? "Activar plan" : "Ver plan"}
        </Link>
      </Button>
    </div>
  );
}
