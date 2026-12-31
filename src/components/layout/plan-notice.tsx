"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { MeterBar } from "~/components/common/meter-bar";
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
  const pathname = usePathname();
  const { workspace, isOwner } = useWorkspace();
  const { today } = usePeriod();
  const { timeZone } = useAppSettings();
  const { reason, trialEndsAt } = workspace.access;

  if (!isOwner || (reason !== "TRIAL" && reason !== "EXPIRED")) return null;
  if (pathname === "/settings/billing") return null;

  const days =
    reason === "TRIAL" && trialEndsAt
      ? civilDaysBetween(today, civilToday(timeZone, trialEndsAt))
      : 0;
  const isOver = reason === "EXPIRED";

  return (
    <div className="border-sidebar-border space-y-3 rounded-lg border p-3 group-data-[collapsible=icon]:hidden">
      <div className="space-y-2">
        <p className="text-ui font-medium">
          {isOver ? "Sin plan activo" : remaining(days)}
        </p>
        <MeterBar ratio={isOver ? 1 : 1 - days / TRIAL_DAYS} />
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
