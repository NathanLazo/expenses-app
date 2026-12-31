import { CategoryIcon } from "~/components/common/category-icon";
import { RowReceipt } from "~/components/common/list-row";
import { cn } from "~/lib/utils";

type MovementRowProps = {
  icon: string;
  color: string;
  title: string;
  detail?: React.ReactNode;
  receipt?: { url: string; label: string } | null;
  /** Ya con formato. */
  amount?: string;
  note?: string;
  /** Es lo único de la tarjeta: se lee completo y el importe es lo grande. */
  isLead?: boolean;
};

export function MovementRow({
  icon,
  color,
  title,
  detail,
  receipt,
  amount,
  note,
  isLead = false,
}: MovementRowProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 px-4",
        isLead ? "min-h-16 py-3" : "min-h-12 py-1.5",
      )}
    >
      <CategoryIcon icon={icon} color={color} size={isLead ? "md" : "sm"} />
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "font-medium",
            isLead ? "text-title [overflow-wrap:anywhere]" : "text-ui truncate",
          )}
        >
          {title}
        </p>
        {detail ? (
          <div
            className={cn(
              "text-muted-foreground",
              isLead ? "text-ui" : "truncate text-xs",
            )}
          >
            {detail}
          </div>
        ) : null}
      </div>
      {receipt ? <RowReceipt {...receipt} title={title} /> : null}
      {amount ? (
        <div className="shrink-0 text-right">
          <p
            className={cn(
              "font-medium tabular-nums",
              isLead ? "text-figure" : "text-ui",
            )}
          >
            {amount}
          </p>
          {note ? (
            <p className="text-muted-foreground text-xs tabular-nums">{note}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
