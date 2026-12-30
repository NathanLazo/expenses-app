"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet";
import { useIsMobile } from "~/hooks/use-mobile";
import { cn } from "~/lib/utils";

type ResponsiveModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  /** Ancho máximo del diálogo en escritorio. */
  className?: string;
};

/**
 * Un solo contenedor para todos los formularios de la app: Dialog centrado en
 * escritorio y hoja inferior en el teléfono, más cómoda para el pulgar. El
 * contenido va en `ModalBody` y las acciones en `ModalFooter`, que no se va al
 * hacer scroll.
 */
export function ResponsiveModal({
  open,
  onOpenChange,
  title,
  description,
  children,
  className,
}: ResponsiveModalProps) {
  const isMobile = useIsMobile();
  // Sin descripción, Radix pide decir de forma explícita que no la hay.
  const a11y = description ? {} : { "aria-describedby": undefined };

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="bottom"
          className="max-h-[92svh] gap-0"
          // Enfocar un campo abre el teclado: sólo lo hace quien lo pide con
          // `autoFocus`.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}
          {...a11y}
        >
          <SheetHeader className="gap-0.5 border-b px-4 pb-3 text-left">
            <SheetTitle className="text-title font-medium">{title}</SheetTitle>
            {description ? (
              <SheetDescription className="text-ui">
                {description}
              </SheetDescription>
            ) : null}
          </SheetHeader>
          <div className="min-h-0 overflow-y-auto overscroll-contain">
            {children}
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "flex max-h-[90svh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg",
          className,
        )}
        {...a11y}
      >
        <DialogHeader className="shrink-0 gap-0.5 border-b px-6 py-3.5 pr-12">
          <DialogTitle className="text-title font-medium">{title}</DialogTitle>
          {description ? (
            <DialogDescription className="text-ui">
              {description}
            </DialogDescription>
          ) : null}
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto overscroll-contain">
          {children}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ModalBody({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div className={cn("space-y-6 px-4 py-5 md:px-6", className)} {...props} />
  );
}

export function ModalFooter({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "bg-background sticky bottom-0 z-10 flex items-center justify-end gap-2 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-6",
        className,
      )}
      {...props}
    />
  );
}
