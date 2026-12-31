"use client";

import { useUrlParam } from "~/hooks/use-url-param";

/** Enlace que abre la página con su formulario de alta: `/income?nuevo=1`. Los
 *  demás valores llegan al formulario ya escritos. */
export const createHref = (href: string, values?: Record<string, string>) =>
  `${href}?${new URLSearchParams({ nuevo: "1", ...values }).toString()}`;

/** Abre el formulario si se llegó con ese enlace. */
export const useCreateParam = (onCreate: (values: URLSearchParams) => void) =>
  useUrlParam("nuevo", (_, values) => onCreate(values));
