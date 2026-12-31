import Link from "next/link";

import { Bullet } from "~/components/charts/bullet";
import { CategoryIcon } from "~/components/common/category-icon";
import { cn } from "~/lib/utils";

type BarRowProps = {
  icon: string;
  color: string;
  name: string;
  /** Dato corto junto al nombre. */
  detail?: string;
  value: number;
  reference?: number | null;
  isLimit?: boolean;
  /** La misma para todas las filas de una lista. */
  scale: number;
  /** Ya con formato. */
  amount: string;
  note?: string;
  isNoteBad?: boolean;
  /** Sin él, la fila sólo informa. */
  href?: string;
  onOpen?: () => void;
};

/** Fila de una lista ordenada: quién es, cuánto pesa y cuánto suma. */
export function BarRow({
  icon,
  color,
  name,
  detail,
  value,
  reference,
  isLimit,
  scale,
  amount,
  note,
  isNoteBad = false,
  href,
  onOpen,
}: BarRowProps) {
  const content = (
    <>
      <CategoryIcon icon={icon} color={color} size="sm" />
      <span className="min-w-0 space-y-1.5">
        <span className="text-ui block truncate font-medium">
          {name}
          {detail ? (
            <span className="text-muted-foreground font-normal">
              {` ${detail}`}
            </span>
          ) : null}
        </span>
        <Bullet
          value={value}
          reference={reference}
          isLimit={isLimit}
          scale={scale}
          color={color}
        />
      </span>
      <span className="text-right tabular-nums">
        <span className="text-ui block font-medium">{amount}</span>
        {note ? (
          <span
            className={cn(
              "block text-xs",
              isNoteBad ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {note}
          </span>
        ) : null}
      </span>
    </>
  );

  const className =
    "grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2";

  return (
    <li>
      {href ? (
        <Link
          href={href}
          onClick={onOpen}
          className={cn(
            className,
            "hover:bg-accent/50 focus-visible:ring-ring/50 transition-colors duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-inset",
          )}
        >
          {content}
        </Link>
      ) : (
        <div className={className}>{content}</div>
      )}
    </li>
  );
}
