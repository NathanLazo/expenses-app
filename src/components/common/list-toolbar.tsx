"use client";

import { Download, Search } from "lucide-react";

import { SegmentedControl } from "~/components/common/segmented-control";
import { PAGE_SEARCH_PROPS } from "~/components/layout/use-shortcuts";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "~/components/ui/tooltip";
import { isKeyboardDriven } from "~/lib/input-mode";

export type ListOrder = "fecha" | "monto";

const ORDERS = [
  { value: "fecha", label: "Fecha" },
  { value: "monto", label: "Monto" },
] as const;

/** Buscar, ordenar y descargar una lista de movimientos. `/` enfoca el buscador
 *  y Escape lo limpia. En un teléfono, al escribir el campo ocupa toda la fila. */
export function ListToolbar({
  searchLabel,
  search,
  onSearchChange,
  order,
  onOrderChange,
  onExport,
}: {
  searchLabel: string;
  search: string;
  onSearchChange: (text: string) => void;
  order: ListOrder;
  onOrderChange: (order: ListOrder) => void;
  /** Sin él, no hay nada que descargar. */
  onExport?: () => void;
}) {
  return (
    <div className="group/toolbar flex items-center gap-1 p-2 @sm:gap-2">
      <div className="relative min-w-0 flex-1">
        <Search
          aria-hidden
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
        />
        <Input
          {...PAGE_SEARCH_PROPS}
          type="search"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") onSearchChange("");
            // La lista ya se filtró al escribir: en un teléfono, "buscar" sólo
            // quita el teclado de encima.
            if (event.key === "Enter" && !isKeyboardDriven()) {
              event.currentTarget.blur();
            }
          }}
          enterKeyHint="search"
          placeholder="Buscar"
          aria-label={searchLabel}
          className="h-8 border-transparent bg-transparent pr-1 pl-9 shadow-none dark:bg-transparent"
        />
      </div>
      <SegmentedControl
        label="Ordenar por"
        options={ORDERS}
        value={order}
        onValueChange={onOrderChange}
        className="@max-md:group-has-[input:focus]/toolbar:hidden"
      />
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground size-8 @max-md:group-has-[input:focus]/toolbar:hidden"
            aria-label="Descargar la lista en CSV"
            disabled={!onExport}
            onClick={onExport}
          >
            <Download />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Descargar CSV</TooltipContent>
      </Tooltip>
    </div>
  );
}
