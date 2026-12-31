"use client";

import { MoreVertical } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

import { MemberAvatar, personName } from "~/components/common/member-avatar";
import { ReceiptViewer } from "~/components/expenses/receipt-viewer";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Skeleton } from "~/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "~/components/ui/tooltip";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { cn } from "~/lib/utils";

/** Piezas de las listas de gastos, ingresos y suscripciones. */

/** Una fila se abre tocando cualquier parte; las acciones sueltas quedan por
 *  encima de esa zona. */
export const ROW_CLASS =
  "pointer-fine:has-[[data-row]:hover]:bg-accent/40 has-[[data-row]:active]:bg-accent/70 relative min-h-14 items-center gap-x-3 px-4 py-2 transition-colors duration-150";

/** Lo que ocupa el botón de acciones de una fila. Con este margen, los totales
 *  caen en la misma columna que los montos. */
export const AMOUNT_COLUMN_CLASS = "pr-13";

/** Nombre de la fila. Con `onOpen`, su botón cubre la fila completa. */
export function RowTitle({
  children,
  onOpen,
}: {
  children: string;
  onOpen?: () => void;
}) {
  if (!onOpen) {
    return <p className="text-ui truncate font-medium">{children}</p>;
  }
  return (
    <button
      type="button"
      data-row
      onClick={onOpen}
      className="text-ui focus-visible:after:ring-ring/50 block max-w-full truncate text-left font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-[3px] focus-visible:after:ring-inset"
    >
      <span className="sr-only">Editar </span>
      {children}
    </button>
  );
}

/** Miniatura del ticket o la factura; se agranda al tocarla. */
export function RowReceipt({
  url,
  label,
  title,
}: {
  url: string;
  /** "Ver ticket de Café" */
  label: string;
  title: string;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label={label}
        className="focus-visible:ring-ring/50 relative size-8 shrink-0 overflow-hidden rounded-sm transition-opacity duration-150 outline-none hover:opacity-80 focus-visible:ring-[3px]"
      >
        <Image
          src={url}
          alt=""
          fill
          sizes="32px"
          className="image-outline object-cover"
        />
      </button>
      <ReceiptViewer
        url={isOpen ? url : null}
        onClose={() => setIsOpen(false)}
        title={title}
      />
    </>
  );
}

/** Quién lo registró. Sólo dice algo cuando hay más de una persona. */
export function RowAuthor({
  person,
}: {
  person: { name: string | null; image: string | null } | null;
}) {
  const { isShared } = useWorkspace();
  if (!isShared || !person) return null;

  const text = `Lo registró ${personName(person)}`;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="relative hidden shrink-0 @md:block">
          <MemberAvatar person={person} className="size-6" />
          <span className="sr-only">{text}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent>{text}</TooltipContent>
    </Tooltip>
  );
}

/** Botón con las acciones de una fila. Recibe los `<DropdownMenuItem>`. */
export function RowMenu({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground relative -mr-2 size-8 shrink-0"
          aria-label={`Acciones de ${title}`}
        >
          <MoreVertical />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Franja que separa un grupo de filas y dice cuánto suma. */
export function GroupHeader({
  label,
  total,
}: {
  label: string;
  total: string;
}) {
  const { canWrite } = useWorkspace();

  return (
    <header
      className={cn(
        "bg-muted/50 text-muted-foreground flex h-9 items-center justify-between gap-3 border-y px-4 text-xs",
        canWrite && AMOUNT_COLUMN_CLASS,
      )}
    >
      <h3 className="truncate font-medium first-letter:uppercase">{label}</h3>
      <span className="tabular-nums">{total}</span>
    </header>
  );
}

/** Misma forma que las filas reales, para que nada brinque al llegar. */
export function RowsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div aria-hidden className="divide-y">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex min-h-14 items-center gap-3 px-4 py-2">
          <Skeleton className="size-8 rounded-full" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="h-3.5 w-20" />
        </div>
      ))}
    </div>
  );
}
