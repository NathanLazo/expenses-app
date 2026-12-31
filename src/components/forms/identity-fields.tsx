"use client";

import { useId } from "react";
import { useFormContext } from "react-hook-form";
import { z } from "zod";

import { CategoryIcon } from "~/components/common/category-icon";
import { ColorPicker } from "~/components/forms/color-picker";
import { IconPicker } from "~/components/forms/icon-picker";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "~/components/ui/form";
import { Input } from "~/components/ui/input";

/** Cómo se reconoce una categoría o un cliente en las listas y gráficas. */
export const identitySchema = (maxName: number) => ({
  name: z
    .string()
    .trim()
    .min(1, "Escribe un nombre")
    .max(maxName, `Máximo ${maxName} caracteres`),
  icon: z.string(),
  color: z.string(),
});

type Identity = { name: string; icon: string; color: string };

/** Nombre, icono y color. Van dentro de un `<Form>` que tenga esos campos. */
export function IdentityFields({
  icons,
  placeholder,
  autoFocus,
}: {
  icons: readonly string[];
  placeholder: string;
  autoFocus?: boolean;
}) {
  const id = useId();
  const form = useFormContext<Identity>();

  return (
    <>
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
                  autoFocus={autoFocus}
                  autoComplete="off"
                  placeholder={placeholder}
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
            <FormLabel id={`${id}-icono`} htmlFor={undefined}>
              Icono
            </FormLabel>
            <FormControl>
              <IconPicker
                aria-labelledby={`${id}-icono`}
                options={icons}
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
            <FormLabel id={`${id}-color`} htmlFor={undefined}>
              Color
            </FormLabel>
            <FormControl>
              <ColorPicker
                aria-labelledby={`${id}-color`}
                value={field.value}
                onValueChange={field.onChange}
              />
            </FormControl>
          </FormItem>
        )}
      />
    </>
  );
}
