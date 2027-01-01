import Link from "next/link";

import { cn } from "~/lib/utils";

/** También para un botón dentro de una frase. */
export const TEXT_LINK_CLASS =
  "text-foreground decoration-border hover:decoration-foreground focus-visible:ring-ring/50 rounded-sm font-medium underline underline-offset-4 transition-colors duration-150 outline-none focus-visible:ring-[3px]";

/** Enlace dentro de una frase. */
export function TextLink({
  className,
  ...props
}: React.ComponentProps<typeof Link>) {
  return <Link className={cn(TEXT_LINK_CLASS, className)} {...props} />;
}
