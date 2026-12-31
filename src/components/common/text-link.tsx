import Link from "next/link";

import { cn } from "~/lib/utils";

/** Enlace dentro de una frase. */
export function TextLink({
  className,
  ...props
}: React.ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(
        "text-foreground decoration-border hover:decoration-foreground focus-visible:ring-ring/50 rounded-sm font-medium underline underline-offset-4 transition-colors duration-150 outline-none focus-visible:ring-[3px]",
        className,
      )}
      {...props}
    />
  );
}
