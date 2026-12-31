"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { CategoryIcon } from "~/components/common/category-icon";
import { AddFieldButton } from "~/components/forms/add-field-button";
import { ColorPicker } from "~/components/forms/color-picker";
import { FormFooter } from "~/components/forms/form-footer";
import { IconPicker } from "~/components/forms/icon-picker";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "~/components/ui/form";
import { Input } from "~/components/ui/input";
import { ModalBody } from "~/components/ui/responsive-modal";
import { Textarea } from "~/components/ui/textarea";
import type { ClientWithTotals } from "~/lib/api-types";

const CLIENT_ICONS = ["💼", "🏢", "🧑‍💻", "🏬", "🌐", "📐", "🎬", "🛠️"];

const clientSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Escribe un nombre")
    .max(60, "Máximo 60 caracteres"),
  icon: z.string(),
  color: z.string(),
  notes: z.string().trim().max(200, "Máximo 200 caracteres"),
});

export type ClientFormValues = z.infer<typeof clientSchema>;

export function ClientForm({
  client,
  color,
  onSubmit,
  onCancel,
  onDelete,
  isPending,
}: {
  /** El que se edita; sin él, es uno nuevo. */
  client?: ClientWithTotals;
  /** Color sugerido para uno nuevo. */
  color: string;
  onSubmit: (values: ClientFormValues) => void;
  onCancel: () => void;
  onDelete?: () => void;
  isPending?: boolean;
}) {
  const [hasNotes, setHasNotes] = useState(Boolean(client?.notes));
  const form = useForm<ClientFormValues>({
    resolver: zodResolver(clientSchema),
    defaultValues: {
      name: client?.name ?? "",
      icon: client?.icon ?? "💼",
      color: client?.color ?? color,
      notes: client?.notes ?? "",
    },
  });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <ModalBody>
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Nombre</FormLabel>
                <div className="flex items-center gap-3">
                  <CategoryIcon
                    icon={form.watch("icon")}
                    color={form.watch("color")}
                  />
                  <FormControl>
                    <Input
                      {...field}
                      autoFocus={!client}
                      autoComplete="off"
                      placeholder="Estudio Marea"
                    />
                  </FormControl>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="icon"
            render={({ field }) => (
              <FormItem>
                <FormLabel id="cliente-icono" htmlFor={undefined}>
                  Icono
                </FormLabel>
                <FormControl>
                  <IconPicker
                    aria-labelledby="cliente-icono"
                    options={CLIENT_ICONS}
                    value={field.value}
                    onValueChange={field.onChange}
                  />
                </FormControl>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="color"
            render={({ field }) => (
              <FormItem>
                <FormLabel id="cliente-color" htmlFor={undefined}>
                  Color
                </FormLabel>
                <FormControl>
                  <ColorPicker
                    aria-labelledby="cliente-color"
                    value={field.value}
                    onValueChange={field.onChange}
                  />
                </FormControl>
              </FormItem>
            )}
          />
          {hasNotes ? (
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nota</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      rows={2}
                      autoFocus={!client?.notes}
                      className="resize-none"
                      placeholder="Contacto, condiciones de pago"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          ) : (
            <div className="-mt-2 -ml-2.5">
              <AddFieldButton onClick={() => setHasNotes(true)}>
                Agregar nota
              </AddFieldButton>
            </div>
          )}
        </ModalBody>
        <FormFooter
          submitLabel={client ? "Guardar cambios" : "Crear cliente"}
          isPending={isPending}
          onCancel={onCancel}
          onDelete={onDelete}
        />
      </form>
    </Form>
  );
}
