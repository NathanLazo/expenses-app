"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import {
  ReceiptField,
  useDiscardReceipt,
} from "~/components/expenses/receipt-field";
import { ReceiptViewer } from "~/components/expenses/receipt-viewer";
import { CategoryPicker } from "~/components/forms/category-picker";
import { DateField } from "~/components/forms/date-field";
import { MoneyInput } from "~/components/forms/money-input";
import { Button } from "~/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "~/components/ui/form";
import { Input } from "~/components/ui/input";
import { ModalBody, ModalFooter } from "~/components/ui/responsive-modal";
import { useAppSettings } from "~/hooks/use-app-settings";
import { useToday } from "~/hooks/use-today";
import { amountField, amountToText, parseAmount } from "~/lib/amount";
import type { CategoryWithStats } from "~/lib/api-types";
import { type CivilDate, civilMoment, civilToday } from "~/lib/civil-date";
import { ivaIncludedIn } from "~/lib/income";

const expenseFormSchema = (currency: string) =>
  z
    .object({
      amount: amountField(currency, { isRequired: true }),
      iva: amountField(currency),
      description: z.string().trim().max(120, "Máximo 120 caracteres"),
      categoryId: z.string().min(1, "Elige una categoría"),
      on: z.string(),
      image: z.string().url().nullable(),
    })
    .superRefine((values, ctx) => {
      const iva = parseAmount(values.iva, currency);
      const amount = parseAmount(values.amount, currency);
      if (iva !== null && amount !== null && iva > amount) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["iva"],
          message: "El IVA va incluido en el monto: no puede ser mayor",
        });
      }
    });

type ExpenseFormValues = z.infer<ReturnType<typeof expenseFormSchema>>;

export type ExpenseSubmitValues = {
  amount: number;
  iva: number | null;
  description: string | null;
  categoryId: string;
  date: Date;
  image: string | null;
};

/** Lo que ya se sabe de un gasto nuevo al abrir el formulario. */
export type ExpenseDraft = {
  amount?: number;
  description?: string | null;
  categoryId?: string;
  on?: CivilDate;
};

type ExpenseFormProps = {
  categories: CategoryWithStats[];
  /** El gasto que se edita; sin él, es uno nuevo. */
  expense?: ExpenseSubmitValues;
  draft?: ExpenseDraft;
  onSubmit: (values: ExpenseSubmitValues) => void;
  onCancel: () => void;
  onDelete?: () => void;
  isPending?: boolean;
};

export function ExpenseForm({
  categories,
  expense,
  draft,
  onSubmit,
  onCancel,
  onDelete,
  isPending,
}: ExpenseFormProps) {
  const { currency, timeZone } = useAppSettings();
  const today = useToday(timeZone);

  const [isUploading, setIsUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [hasIva, setHasIva] = useState((expense?.iva ?? null) !== null);

  const schema = useMemo(() => expenseFormSchema(currency), [currency]);
  const form = useForm<ExpenseFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      amount: amountToText(expense?.amount ?? draft?.amount, currency),
      iva: amountToText(expense?.iva, currency),
      description: expense?.description ?? draft?.description ?? "",
      categoryId: expense?.categoryId ?? draft?.categoryId ?? "",
      on: expense ? civilToday(timeZone, expense.date) : (draft?.on ?? today),
      image: expense?.image ?? null,
    },
  });

  const discardReceipt = useDiscardReceipt();

  /**
   * Si el usuario sube una foto y luego cancela, esa imagen nunca quedará
   * ligada a un gasto: la soltamos para no dejar basura en el store.
   */
  const handleCancel = () => {
    const current = form.getValues("image");
    if (current && current !== expense?.image) discardReceipt(current);
    onCancel();
  };

  const amount = parseAmount(form.watch("amount"), currency) ?? 0;

  const handleSubmit = form.handleSubmit((values) =>
    onSubmit({
      amount: parseAmount(values.amount, currency) ?? 0,
      iva: parseAmount(values.iva, currency),
      description: values.description.trim() || null,
      categoryId: values.categoryId,
      date: civilMoment(values.on, timeZone, expense?.date),
      image: values.image,
    }),
  );

  return (
    <Form {...form}>
      <form onSubmit={handleSubmit} noValidate>
        <ModalBody>
          <FormField
            control={form.control}
            name="amount"
            render={({ field: { onChange, ...field } }) => (
              <FormItem>
                <FormLabel>Monto</FormLabel>
                <FormControl>
                  <MoneyInput
                    {...field}
                    isHero
                    autoFocus={!expense}
                    onValueChange={onChange}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="categoryId"
            render={({ field }) => (
              <FormItem>
                <FormLabel id="gasto-categoria" htmlFor={undefined}>
                  Categoría
                </FormLabel>
                <FormControl>
                  <CategoryPicker
                    aria-labelledby="gasto-categoria"
                    categories={categories}
                    value={field.value}
                    onValueChange={field.onChange}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Descripción</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    placeholder="Súper de la semana"
                    autoComplete="off"
                  />
                </FormControl>
                <FormDescription>
                  Opcional. Sin ella verás el nombre de la categoría.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="on"
              render={({ field }) => (
                <FormItem className="min-w-0">
                  <FormLabel>Fecha</FormLabel>
                  <FormControl>
                    <DateField
                      value={field.value}
                      onValueChange={field.onChange}
                      max={today}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="image"
              render={({ field }) => (
                <FormItem className="min-w-0">
                  <FormLabel htmlFor={undefined}>Ticket</FormLabel>
                  <ReceiptField
                    value={field.value}
                    onChange={field.onChange}
                    onUploadingChange={setIsUploading}
                    onPreview={setPreviewUrl}
                    disabled={isPending}
                  />
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          {hasIva ? (
            <FormField
              control={form.control}
              name="iva"
              render={({ field: { onChange, ...field } }) => (
                <FormItem>
                  <FormLabel>IVA acreditable</FormLabel>
                  <FormControl>
                    <MoneyInput
                      {...field}
                      autoFocus={!expense}
                      onValueChange={onChange}
                      action={
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="h-7 shrink-0 px-2 text-xs"
                          disabled={amount === 0}
                          aria-label="Calcular el IVA contenido en el monto pagado"
                          onClick={() =>
                            onChange(
                              amountToText(ivaIncludedIn(amount), currency),
                            )
                          }
                        >
                          Calcular 16%
                        </Button>
                      }
                    />
                  </FormControl>
                  <FormDescription>
                    Sólo si está facturado. Va incluido en el monto y sirve para
                    estimar cuánto apartar.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted-foreground -mt-2 -ml-2.5 font-normal"
              onClick={() => setHasIva(true)}
            >
              <Plus />
              Agregar IVA
            </Button>
          )}
        </ModalBody>

        <ModalFooter>
          {onDelete ? (
            <Button
              type="button"
              variant="ghost"
              className="text-destructive hover:text-destructive hover:bg-destructive/10 mr-auto -ml-2 px-2"
              disabled={isPending}
              onClick={onDelete}
            >
              <Trash2 />
              Eliminar
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            className="max-md:hidden"
            onClick={handleCancel}
            disabled={isPending}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            className="max-md:h-11 max-md:flex-1"
            disabled={Boolean(isPending) || isUploading}
          >
            {expense ? "Guardar cambios" : "Registrar gasto"}
          </Button>
        </ModalFooter>
      </form>

      <ReceiptViewer url={previewUrl} onClose={() => setPreviewUrl(null)} />
    </Form>
  );
}
