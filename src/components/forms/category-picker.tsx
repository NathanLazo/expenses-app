"use client";

import * as RadioGroup from "@radix-ui/react-radio-group";
import { Check } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "~/components/ui/button";
import type { CategoryWithStats } from "~/lib/api-types";

/** Con más que esto, el resto espera detrás de un botón. */
const VISIBLE = 9;

type CategoryPickerProps = {
  id?: string;
  categories: CategoryWithStats[];
  value: string;
  onValueChange: (id: string) => void;
  disabled?: boolean;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

/**
 * Categorías a la vista: elegir cuesta un toque y no abrir una lista. Van
 * primero las que más se usan.
 */
export function CategoryPicker({
  categories,
  value,
  onValueChange,
  disabled,
  ...props
}: CategoryPickerProps) {
  const [showsAll, setShowsAll] = useState(false);

  const sorted = useMemo(
    () => [...categories].sort((a, b) => b._count.expenses - a._count.expenses),
    [categories],
  );
  // La elegida siempre se ve, aunque sea de las que casi no se usan.
  const visible = sorted.filter(
    (category, index) => showsAll || index < VISIBLE || category.id === value,
  );
  const hidden = sorted.length - visible.length;

  return (
    <RadioGroup.Root
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      loop
      className="flex flex-wrap gap-2"
      {...props}
    >
      {visible.map(({ id, name, icon, color }) => (
        <RadioGroup.Item
          key={id}
          value={id}
          className="group text-ui focus-visible:ring-ring/50 data-[state=unchecked]:hover:bg-accent/60 relative inline-flex h-8 max-w-full items-center gap-1.5 rounded-md border px-2.5 transition-[background-color,border-color,transform] duration-150 outline-none focus-visible:ring-[3px] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 data-[state=checked]:border-(--category) data-[state=checked]:bg-(--category)/12 data-[state=checked]:font-medium motion-reduce:active:scale-100 pointer-coarse:h-10"
          style={{ "--category": color } as React.CSSProperties}
        >
          <span aria-hidden>{icon}</span>
          <span className="truncate">{name}</span>
          <Check
            aria-hidden
            className="hidden size-3.5 shrink-0 group-data-[state=checked]:block"
          />
        </RadioGroup.Item>
      ))}
      {hidden > 0 ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-muted-foreground font-normal pointer-coarse:h-10"
          onClick={() => setShowsAll(true)}
        >
          {`Ver ${hidden} más`}
        </Button>
      ) : null}
    </RadioGroup.Root>
  );
}
