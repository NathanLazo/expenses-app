"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import dynamic from "next/dynamic";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import type { LimitChartCycle } from "~/components/charts/limit-chart";
import { AddFieldButton } from "~/components/forms/add-field-button";
import { amountField } from "~/components/forms/amount-field";
import { FormFooter } from "~/components/forms/form-footer";
import {
  IdentityFields,
  identitySchema,
} from "~/components/forms/identity-fields";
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
import { ModalBody } from "~/components/ui/responsive-modal";
import { Textarea } from "~/components/ui/textarea";
import { useAppSettings } from "~/hooks/use-app-settings";
import { amountToText, parseAmount } from "~/lib/amount";
import type { CategoryWithStats } from "~/lib/api-types";

const LimitChart = dynamic(() => import("~/components/charts/limit-chart"), {
  ssr: false,
  loading: () => <div className="h-28" />,
});

const CATEGORY_ICONS = [
  ...["💰", "🏠", "🛒", "🍔", "🚗", "💊"],
  ...["🎬", "👕", "📚", "✈️", "🎮", "🐶"],
];

const categorySchema = (currency: string) =>
  z.object({
    ...identitySchema(40),
    limit: amountField(currency),
    description: z.string().trim().max(200, "Máximo 200 caracteres"),
  });

type CategoryFormValues = z.infer<ReturnType<typeof categorySchema>>;

export type CategorySubmitValues = {
  name: string;
  icon: string;
  color: string;
  budget: number | null;
  description: string;
};

export function CategoryForm({
  category,
  color,
  cycles,
  average,
  onSubmit,
  onCancel,
  onDelete,
  isPending,
}: {
  /** La que se edita; sin ella, es una nueva. */
  category?: CategoryWithStats;
  /** Color sugerido para una nueva. */
  color: string;
  /** Lo gastado en los últimos periodos. */
  cycles: LimitChartCycle[];
  average: number;
  onSubmit: (values: CategorySubmitValues) => void;
  onCancel: () => void;
  onDelete?: () => void;
  isPending?: boolean;
}) {
  const { currency } = useAppSettings();
  const [hasDescription, setHasDescription] = useState(
    Boolean(category?.description),
  );
  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema(currency)),
    defaultValues: {
      name: category?.name ?? "",
      icon: category?.icon ?? "💰",
      color: category?.color ?? color,
      limit: amountToText(category?.budget, currency),
      description: category?.description ?? "",
    },
  });

  // Vacío o cero es no tener límite.
  const readLimit = (text: string) => {
    const amount = parseAmount(text, currency);
    return amount && amount > 0 ? amount : null;
  };
  const averageText = amountToText(average, currency);

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit(({ limit, ...values }) =>
          onSubmit({ ...values, budget: readLimit(limit) }),
        )}
      >
        <ModalBody>
          <IdentityFields
            icons={CATEGORY_ICONS}
            placeholder="Despensa"
            autoFocus={!category}
          />

          <div className="space-y-4">
            <FormField
              control={form.control}
              name="limit"
              render={({ field: { onChange, ...field } }) => (
                <FormItem>
                  <FormLabel>Límite por periodo</FormLabel>
                  <FormControl>
                    <MoneyInput
                      {...field}
                      onValueChange={onChange}
                      action={
                        average > 0 && field.value !== averageText ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="h-7 shrink-0 px-2 text-xs"
                            onClick={() => onChange(averageText)}
                          >
                            Usar promedio
                          </Button>
                        ) : null
                      }
                    />
                  </FormControl>
                  {cycles.some(({ total }) => total > 0) ? null : (
                    <FormDescription>
                      Opcional. Verás cuánto te queda y cuándo te pasas.
                    </FormDescription>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />
            {cycles.some(({ total }) => total > 0) ? (
              <LimitPreview
                cycles={cycles}
                average={average}
                limit={readLimit(form.watch("limit"))}
                color={form.watch("color")}
              />
            ) : null}
          </div>

          {hasDescription ? (
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Descripción</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      rows={2}
                      autoFocus={!category?.description}
                      className="resize-none"
                      placeholder="Súper, mercado y limpieza"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          ) : (
            <div className="-mt-2 -ml-2.5">
              <AddFieldButton onClick={() => setHasDescription(true)}>
                Agregar descripción
              </AddFieldButton>
            </div>
          )}
        </ModalBody>

        <FormFooter
          submitLabel={category ? "Guardar cambios" : "Crear categoría"}
          isPending={isPending}
          onCancel={onCancel}
          onDelete={onDelete}
        />
      </form>
    </Form>
  );
}

/** Qué habría pasado con ese límite en los últimos periodos. */
function LimitPreview({
  cycles,
  average,
  limit,
  color,
}: {
  cycles: LimitChartCycle[];
  average: number;
  limit: number | null;
  color: string;
}) {
  const { formatAmount } = useAppSettings();
  const over = cycles.filter(({ total }) => total > (limit ?? Infinity)).length;

  return (
    <div className="space-y-2">
      <LimitChart cycles={cycles} limit={limit} color={color} />
      <p className="text-muted-foreground text-xs tabular-nums">
        {limit === null
          ? average > 0
            ? `En un periodo normal gastas ${formatAmount(average)}.`
            : "Todavía no hay un periodo cerrado para comparar."
          : over === 0
            ? "Con este límite no te habrías pasado en ninguno de estos periodos."
            : `Con este límite te habrías pasado en ${over} de ${cycles.length} periodos.`}
      </p>
    </div>
  );
}
