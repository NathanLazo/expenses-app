"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { AddFieldButton } from "~/components/forms/add-field-button";
import { FormFooter } from "~/components/forms/form-footer";
import {
  IdentityFields,
  identitySchema,
} from "~/components/forms/identity-fields";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "~/components/ui/form";
import { ModalBody } from "~/components/ui/responsive-modal";
import { Textarea } from "~/components/ui/textarea";
import type { ClientWithTotals } from "~/lib/api-types";

const CLIENT_ICONS = ["💼", "🏢", "🧑‍💻", "🏬", "🌐", "📐", "🎬", "🛠️"];

const clientSchema = z.object({
  ...identitySchema(60),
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
          <IdentityFields
            icons={CLIENT_ICONS}
            placeholder="Estudio Marea"
            autoFocus={!client}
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
