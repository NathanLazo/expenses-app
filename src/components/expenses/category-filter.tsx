"use client";

import * as RadioGroup from "@radix-ui/react-radio-group";

import { cn } from "~/lib/utils";

/** Radix no admite un valor vacío: así se llama "todas". */
const ALL = "todas";

export type CategoryShare = {
  id: string;
  name: string;
  icon: string;
  color: string;
  total: number;
  count: number;
};

const CHIP_CLASS =
  "text-ui focus-visible:ring-ring/50 data-[state=checked]:bg-accent data-[state=unchecked]:text-muted-foreground data-[state=unchecked]:hover:bg-accent/50 data-[state=checked]:border-ring pointer-coarse:h-10 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 transition-[background-color,border-color,color,transform] duration-150 outline-none focus-visible:ring-[3px] active:scale-[0.97] motion-reduce:active:scale-100";

/**
 * De qué está hecho el total. La barra reparte el gasto entre las categorías y
 * los botones de abajo filtran la lista; al elegir una, el resto se apaga.
 */
export function CategoryFilter({
  categories,
  total,
  count,
  value,
  onValueChange,
}: {
  categories: CategoryShare[];
  total: number;
  count: number;
  value: string | null;
  onValueChange: (id: string | null) => void;
}) {
  return (
    <div className="space-y-3">
      <div aria-hidden className="flex h-2 gap-0.5 overflow-hidden rounded-sm">
        {categories.map((category) => (
          <span
            key={category.id}
            className={cn(
              "min-w-0.5 transition-opacity duration-200 ease-out",
              value && value !== category.id && "opacity-20",
            )}
            style={{
              flexGrow: total > 0 ? category.total / total : 1,
              backgroundColor: category.color,
            }}
          />
        ))}
      </div>

      <RadioGroup.Root
        aria-label="Filtrar por categoría"
        orientation="horizontal"
        value={value ?? ALL}
        onValueChange={(next) => onValueChange(next === ALL ? null : next)}
        // El margen negativo deja que la fila llegue al borde al deslizarla y el
        // relleno evita que se recorte el anillo de foco.
        className="-mx-4 -my-1 flex scrollbar-none gap-2 overflow-x-auto px-4 py-1 @2xl:flex-wrap"
      >
        <RadioGroup.Item value={ALL} className={CHIP_CLASS}>
          Todas
          <span className="text-muted-foreground text-xs tabular-nums">
            {count}
          </span>
        </RadioGroup.Item>
        {categories.map(({ id, name, icon, count: rows }) => (
          <RadioGroup.Item key={id} value={id} className={CHIP_CLASS}>
            <span aria-hidden>{icon}</span>
            <span className="max-w-40 truncate">{name}</span>
            <span className="text-muted-foreground text-xs tabular-nums">
              {rows}
            </span>
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
    </div>
  );
}
