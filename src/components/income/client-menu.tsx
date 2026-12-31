"use client";

import { ChevronDown, Users } from "lucide-react";

import { CategoryIcon } from "~/components/common/category-icon";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { useAppSettings } from "~/hooks/use-app-settings";
import { INCOME_PERIODS } from "~/lib/income";

export type ClientShare = {
  id: string;
  name: string;
  icon: string;
  color: string;
  net: number;
};

const ALL = "todos";

/** Limita la página a un cliente. También lleva a la lista para editarlos. */
export function ClientMenu({
  shares,
  value,
  onValueChange,
  onManage,
}: {
  /** Quienes pagaron en los periodos de la gráfica, de mayor a menor. */
  shares: ClientShare[];
  value: ClientShare | null;
  onValueChange: (id: string | null) => void;
  /** Ausente en modo lectura. */
  onManage?: () => void;
}) {
  const { formatAmount } = useAppSettings();

  // Sin clientes no hay qué filtrar: queda el acceso para dar de alta el
  // primero.
  if (shares.length === 0) {
    return onManage ? (
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground"
        onClick={onManage}
      >
        <Users />
        Clientes
      </Button>
    ) : null;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          aria-label={`Cliente: ${value?.name ?? "todos"}`}
          className="relative max-w-44 gap-1.5 font-normal @2xl:max-w-64 pointer-coarse:after:absolute pointer-coarse:after:-inset-2"
        >
          {value ? (
            <>
              <span aria-hidden>{value.icon}</span>
              <span className="truncate">{value.name}</span>
            </>
          ) : (
            <span>
              Todos<span className="hidden @md:inline"> los clientes</span>
            </span>
          )}
          <ChevronDown className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel className="text-muted-foreground flex justify-between gap-4 text-xs font-normal">
          <span>Cliente</span>
          <span>{`Neto en ${INCOME_PERIODS} periodos`}</span>
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={value?.id ?? ALL}
          onValueChange={(id) => onValueChange(id === ALL ? null : id)}
        >
          <DropdownMenuRadioItem value={ALL} className="min-h-9">
            Todos los clientes
          </DropdownMenuRadioItem>
          {shares.map(({ id, name, icon, color, net }) => (
            <DropdownMenuRadioItem key={id} value={id} className="min-h-9">
              <CategoryIcon
                icon={icon}
                color={color}
                size="sm"
                className="size-6 text-xs"
              />
              <span className="min-w-0 flex-1 truncate">{name}</span>
              <span className="text-muted-foreground text-xs tabular-nums">
                {formatAmount(net)}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {onManage ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="min-h-9" onSelect={onManage}>
              <Users />
              Administrar clientes
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
