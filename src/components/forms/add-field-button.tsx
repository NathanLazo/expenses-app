import { Plus } from "lucide-react";

import { Button } from "~/components/ui/button";

/** Abre un campo que casi nunca hace falta. */
export function AddFieldButton({
  children,
  ...props
}: React.ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="text-muted-foreground font-normal"
      {...props}
    >
      <Plus />
      {children}
    </Button>
  );
}
