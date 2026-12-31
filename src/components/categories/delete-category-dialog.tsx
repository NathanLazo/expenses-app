"use client";

import { useState } from "react";

import { ConfirmDialog } from "~/components/common/confirm-dialog";
import { Label } from "~/components/ui/label";
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import type { CategoryWithStats } from "~/lib/api-types";
import { listNames } from "~/lib/text";
import { cn } from "~/lib/utils";

/**
 * Eliminar una categoría. Si tiene gastos hay que decidir qué pasa con ellos:
 * pasarlos a otra o eliminarlos también. Una suscripción no se puede eliminar
 * de paso, porque seguiría cobrando.
 */
export function DeleteCategoryDialog({
  open,
  onOpenChange,
  category,
  others,
  isPending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: CategoryWithStats;
  /** A cuáles se pueden pasar sus gastos. */
  others: CategoryWithStats[];
  isPending: boolean;
  onConfirm: (moveTo: string | undefined) => void;
}) {
  const [choice, setChoice] = useState<"mover" | "eliminar" | null>(null);
  const [target, setTarget] = useState("");

  const { expenses, recurringExpenses } = category._count;
  const contents = listNames(
    [
      expenses > 0 && (expenses === 1 ? "1 gasto" : `${expenses} gastos`),
      recurringExpenses > 0 &&
        (recurringExpenses === 1
          ? "1 suscripción"
          : `${recurringExpenses} suscripciones`),
    ].filter((part) => part !== false),
  );
  const canErase = recurringExpenses === 0;

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`¿Eliminar ${category.name}?`}
      description={
        contents
          ? `Tiene ${contents}. Elige qué hacer antes de eliminarla.`
          : "No tiene gastos. No se puede recuperar."
      }
      confirmLabel={
        choice === "eliminar" ? "Eliminar todo" : "Eliminar categoría"
      }
      destructive
      isPending={isPending}
      isBlocked={
        Boolean(contents) &&
        (choice === null || (choice === "mover" && target === ""))
      }
      onConfirm={() => onConfirm(choice === "mover" ? target : undefined)}
    >
      {contents ? (
        <RadioGroup
          aria-label="Qué hacer con lo que tiene"
          value={choice ?? ""}
          onValueChange={(value) => setChoice(value as typeof choice)}
          className="gap-2"
        >
          <Option
            value="mover"
            isSelected={choice === "mover"}
            isDisabled={others.length === 0}
            label="Pasar todo a otra categoría"
            note={
              others.length === 0 ? "Primero crea otra categoría." : undefined
            }
          >
            {choice === "mover" ? (
              <Select value={target} onValueChange={setTarget}>
                <SelectTrigger
                  aria-label="Categoría que recibe todo"
                  className="mt-2 w-full"
                >
                  <SelectValue placeholder="Elige una categoría" />
                </SelectTrigger>
                <SelectContent>
                  {others.map(({ id, name, icon }) => (
                    <SelectItem key={id} value={id}>
                      <span aria-hidden>{icon}</span>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
          </Option>
          <Option
            value="eliminar"
            isSelected={choice === "eliminar"}
            isDisabled={!canErase}
            label={
              expenses === 1
                ? "Eliminar también su gasto"
                : `Eliminar también sus ${expenses} gastos`
            }
            note={
              canErase
                ? "Dejan de contar en tus totales y no se pueden recuperar."
                : "No se puede mientras tenga suscripciones."
            }
          />
        </RadioGroup>
      ) : null}
    </ConfirmDialog>
  );
}

function Option({
  value,
  label,
  note,
  isSelected,
  isDisabled,
  children,
}: {
  value: string;
  label: string;
  note?: string;
  isSelected: boolean;
  isDisabled: boolean;
  children?: React.ReactNode;
}) {
  const id = `eliminar-categoria-${value}`;

  return (
    <div
      className={cn(
        "rounded-md border transition-colors duration-150",
        isSelected && "border-ring bg-accent/50",
        isDisabled && "opacity-60",
      )}
    >
      <Label
        htmlFor={id}
        className="min-h-11 cursor-pointer items-start gap-3 p-3 font-normal has-disabled:cursor-not-allowed"
      >
        <RadioGroupItem
          id={id}
          value={value}
          disabled={isDisabled}
          className="mt-0.5"
        />
        <span className="space-y-1 leading-5">
          <span className="text-ui block font-medium">{label}</span>
          {note ? (
            <span className="text-muted-foreground block text-xs">{note}</span>
          ) : null}
        </span>
      </Label>
      {children ? (
        <div className="-mt-2 px-3 pb-3 pl-10">{children}</div>
      ) : null}
    </div>
  );
}
