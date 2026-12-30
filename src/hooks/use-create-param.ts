"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

/** Enlace que abre la página con su formulario de alta: `/income?nuevo=1`. Los
 *  demás valores llegan al formulario ya escritos. */
export const createHref = (href: string, values?: Record<string, string>) =>
  `${href}?${new URLSearchParams({ nuevo: "1", ...values }).toString()}`;

/** Abre el formulario si se llegó con `?nuevo=1` y limpia la dirección, para que
 *  recargar no lo vuelva a abrir. */
export function useCreateParam(onCreate: (values: URLSearchParams) => void) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const latest = useRef(onCreate);

  useEffect(() => {
    latest.current = onCreate;
  });

  useEffect(() => {
    if (!params.has("nuevo")) return;
    latest.current(new URLSearchParams(params));
    router.replace(pathname, { scroll: false });
  }, [params, pathname, router]);
}
