"use client";

import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { Check, Plus } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";

import { CHIP_CLASS } from "~/components/forms/chip";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import type { ClientWithTotals } from "~/lib/api-types";
import { fold, includesWords } from "~/lib/search-match";
import { cn } from "~/lib/utils";

/** Con más que esto, los demás se buscan por nombre. */
const VISIBLE = 8;

type ClientPickerProps = {
  id?: string;
  clients: ClientWithTotals[];
  value: string | null;
  onValueChange: (id: string | null) => void;
  /** Da de alta un cliente sin salir del formulario y devuelve su id. */
  onCreate: (name: string) => Promise<string | null>;
  disabled?: boolean;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

/**
 * Clientes a la vista, primero los más frecuentes. Es opcional: tocar el elegido
 * lo quita. "Otro cliente" abre un campo que busca y también crea.
 */
export function ClientPicker({
  clients,
  value,
  onValueChange,
  onCreate,
  disabled,
  ...props
}: ClientPickerProps) {
  const [search, setSearch] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // El buscador se va con el foco: lo recibe el cliente elegido en cuanto aparece
  // en la lista, si nadie más lo tomó.
  const chips = useRef<HTMLDivElement>(null);
  const isReturning = useRef(false);
  useLayoutEffect(() => {
    if (!isReturning.current) return;
    const chosen = chips.current?.querySelector<HTMLElement>("[data-state=on]");
    if (!chosen) return;
    isReturning.current = false;
    if (document.activeElement?.contains(chosen)) chosen.focus();
  });

  const sorted = useMemo(
    () => [...clients].sort((a, b) => b._count.incomes - a._count.incomes),
    [clients],
  );
  const name = search?.trim() ?? "";
  const visible = name
    ? sorted.filter((client) => includesWords(client.name, name))
    : // El elegido siempre se ve, aunque sea de los que casi no pagan.
      sorted.filter(({ id }, index) => index < VISIBLE || id === value);
  const known = sorted.find((client) => fold(client.name) === fold(name));

  const pick = (id: string | null) => {
    isReturning.current = search !== null;
    onValueChange(id);
    setSearch(null);
  };

  const pickOrCreate = async () => {
    if (known) return pick(known.id);
    if (!name || isCreating) return;
    setIsCreating(true);
    try {
      const id = await onCreate(name);
      if (id) pick(id);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="space-y-2">
      {search !== null ? (
        <Input
          autoFocus
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            // Sin esto se enviaría el formulario completo.
            event.preventDefault();
            void pickOrCreate();
          }}
          disabled={isCreating}
          maxLength={60}
          autoComplete="off"
          enterKeyHint="done"
          aria-label="Buscar o crear cliente"
          placeholder="Busca o escribe un nombre nuevo"
        />
      ) : null}
      <ToggleGroup.Root
        type="single"
        value={value ?? ""}
        onValueChange={(id) => pick(id || null)}
        disabled={Boolean(disabled) || isCreating}
        className="flex flex-wrap gap-2"
        {...props}
        ref={chips}
      >
        {visible.map(({ id, name: label, icon, color }) => (
          <ToggleGroup.Item
            key={id}
            value={id}
            className={cn(
              CHIP_CLASS,
              "group data-[state=off]:hover:bg-accent/50 data-[state=on]:border-(--client) data-[state=on]:bg-(--client)/12 data-[state=on]:font-medium",
            )}
            style={{ "--client": color } as React.CSSProperties}
          >
            <span aria-hidden>{icon}</span>
            <span className="truncate">{label}</span>
            <Check
              aria-hidden
              className="hidden size-3.5 shrink-0 group-data-[state=on]:block"
            />
          </ToggleGroup.Item>
        ))}
        {search === null ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground font-normal pointer-coarse:h-10"
            disabled={disabled}
            onClick={() => setSearch("")}
          >
            <Plus />
            {clients.length === 0 ? "Agregar cliente" : "Otro cliente"}
          </Button>
        ) : name && !known ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="max-w-full pointer-coarse:h-10"
            disabled={isCreating}
            onClick={() => void pickOrCreate()}
          >
            <Plus />
            <span className="truncate">{`Crear “${name}”`}</span>
          </Button>
        ) : null}
      </ToggleGroup.Root>
    </div>
  );
}
