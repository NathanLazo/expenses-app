import { Wallet } from "lucide-react";

import { siteConfig } from "~/lib/seo";
import { cn } from "~/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-md",
        className,
      )}
    >
      <Wallet className="size-4" />
    </span>
  );
}

export function Brand({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <BrandMark />
      <span className="text-title font-medium">{siteConfig.name}</span>
    </span>
  );
}
