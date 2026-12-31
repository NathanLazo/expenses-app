import { Check } from "lucide-react";

import { CHIP_CLASS } from "~/components/forms/chip";
import { cn } from "~/lib/utils";

/** Opción que se prende y se apaga sola, sin apagar a las demás. */
export function ToggleChip({
  isOn,
  className,
  children,
  ...props
}: React.ComponentProps<"button"> & { isOn: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={isOn}
      className={cn(
        CHIP_CLASS,
        isOn ? "bg-accent border-ring font-medium" : "hover:bg-accent/50",
        className,
      )}
      {...props}
    >
      {isOn ? <Check aria-hidden className="size-3.5" /> : null}
      {children}
    </button>
  );
}
