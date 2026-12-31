"use client";

import { usePathname } from "next/navigation";

import { Kbd, useModKey } from "~/components/common/kbd";
import { usePageAction } from "~/components/layout/page-actions";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";

export function ShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const mod = useModKey();
  const action = usePageAction();
  const isChat = usePathname() === "/chat";

  const shortcuts: { label: string; keys: string[] }[] = [
    { label: "Buscar en todo", keys: [mod, "K"] },
    { label: action?.label ?? "Nuevo gasto", keys: ["N"] },
    {
      label: isChat ? "Escribir al asistente" : "Buscar en esta página",
      keys: ["/"],
    },
    { label: "Mostrar u ocultar el menú", keys: [mod, "B"] },
    { label: "Ver estos atajos", keys: ["?"] },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Atajos de teclado</DialogTitle>
          <DialogDescription className="sr-only">
            Lista de atajos disponibles
          </DialogDescription>
        </DialogHeader>
        <dl className="text-ui divide-y">
          {shortcuts.map(({ label, keys }) => (
            <div key={label} className="flex h-10 items-center justify-between">
              <dt>{label}</dt>
              <dd className="flex gap-1">
                {keys.map((key) => (
                  <Kbd key={key}>{key}</Kbd>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
