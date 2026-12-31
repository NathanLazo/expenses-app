import { initials } from "~/lib/text";
import { cn } from "~/lib/utils";

/** Un espacio es un cuadro; una persona, un círculo. */
export function WorkspaceMark({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "bg-primary text-primary-foreground text-ui flex size-8 shrink-0 items-center justify-center rounded-md font-medium",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
