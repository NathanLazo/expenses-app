"use client";

import * as RadioGroup from "@radix-ui/react-radio-group";
import { useState } from "react";

import { CHIP_CLASS } from "~/components/forms/chip";
import { cn } from "~/lib/utils";

/** Radix no admite un valor vacío: así se llama "todas". */
const ALL = "todas";

/** Las que caben en una fila de escritorio. Llegan de mayor a menor gasto, así
 *  que lo que se guarda pesa poco. */
const SHOWN = 6;

export type CategoryShare = {
  id: string;
  name: string;
  icon: string;
  color: string;
  total: number;
  count: number;
};

const FILTER_CLASS = cn(
  CHIP_CLASS,
  "data-[state=checked]:bg-accent data-[state=checked]:border-ring data-[state=unchecked]:text-muted-foreground data-[state=unchecked]:hover:bg-accent/50",
);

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
  const [isExpanded, setIsExpanded] = useState(false);
  // Guardar una sola no ahorra nada: el botón ocupa lo mismo.
  const canTuck = categories.length > SHOWN + 1;
  const isTucked = (id: string, index: number) =>
    canTuck && !isExpanded && index >= SHOWN && id !== value;
  const tucked = categories.filter(({ id }, index) => isTucked(id, index));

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

      {/* El margen negativo deja que la fila llegue al borde al deslizarla y el
          relleno evita que se recorte el anillo de foco. */}
      <div className="-mx-4 -my-1 flex scrollbar-none gap-2 overflow-x-auto px-4 py-1 @2xl:flex-wrap">
        <RadioGroup.Root
          aria-label="Filtrar por categoría"
          orientation="horizontal"
          value={value ?? ALL}
          onValueChange={(next) => onValueChange(next === ALL ? null : next)}
          className="contents"
        >
          <RadioGroup.Item value={ALL} className={FILTER_CLASS}>
            Todas
            <span className="text-muted-foreground text-xs tabular-nums">
              {count}
            </span>
          </RadioGroup.Item>
          {categories.map(({ id, name, icon, count: rows }, index) => (
            <RadioGroup.Item
              key={id}
              value={id}
              className={cn(FILTER_CLASS, isTucked(id, index) && "@2xl:hidden")}
            >
              <span aria-hidden>{icon}</span>
              <span className="max-w-40 truncate">{name}</span>
              <span className="text-muted-foreground text-xs tabular-nums">
                {rows}
              </span>
            </RadioGroup.Item>
          ))}
        </RadioGroup.Root>
        {canTuck ? (
          <button
            type="button"
            aria-expanded={isExpanded}
            onClick={() => setIsExpanded(!isExpanded)}
            className={cn(
              CHIP_CLASS,
              "text-muted-foreground hover:bg-accent/50 hidden border-transparent @2xl:flex",
            )}
          >
            {isExpanded ? "Menos" : `${tucked.length} más`}
          </button>
        ) : null}
      </div>
    </div>
  );
}
