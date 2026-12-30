"use client";

import Link from "next/link";

import { CategoryIcon } from "~/components/common/category-icon";
import { useAppSettings } from "~/hooks/use-app-settings";
import type { CivilDate } from "~/lib/civil-date";
import { formatDayLabel } from "~/lib/format";
import { cn } from "~/lib/utils";
import type { RouterOutputs } from "~/trpc/react";

/** Cobro de una suscripción que todavía no llega. */
export type PendingCharge = NonNullable<
  RouterOutputs["useRecurring"]["getPending"]["result"]
>[number];

export function PendingCharges({
  charges,
  today,
  rowClassName,
}: {
  charges: PendingCharge[];
  today: CivilDate;
  rowClassName?: string;
}) {
  const { formatAmount } = useAppSettings();

  return (
    <ul className="divide-y">
      {charges.map((charge) => (
        <li key={`${charge.recurringId}-${charge.chargeOn}`}>
          <Link
            href="/subscriptions"
            className={cn(
              "hover:bg-accent/50 focus-visible:ring-ring/50 flex min-h-14 items-center gap-3 px-4 py-2 transition-colors duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-inset",
              rowClassName,
            )}
          >
            <CategoryIcon
              icon={charge.category.icon}
              color={charge.category.color}
              size="sm"
            />
            <span className="min-w-0 flex-1">
              <span className="text-ui block truncate font-medium">
                {charge.name}
              </span>
              <span className="text-muted-foreground block truncate text-xs first-letter:uppercase">
                {formatDayLabel(charge.chargeOn, today)}
              </span>
            </span>
            <span className="text-ui shrink-0 font-medium tabular-nums">
              {formatAmount(charge.amount)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
