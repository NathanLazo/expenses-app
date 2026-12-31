import type { LucideIcon } from "lucide-react";

import { cn } from "~/lib/utils";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
};

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-1 flex-col items-center justify-center gap-3 px-6 py-12 text-center",
        className,
      )}
    >
      <Icon aria-hidden className="text-muted-foreground size-5" />
      <div className="space-y-1">
        <p className="font-medium">{title}</p>
        {description ? (
          <p className="text-muted-foreground text-ui mx-auto max-w-xs text-pretty">
            {description}
          </p>
        ) : null}
      </div>
      {action}
    </div>
  );
}
