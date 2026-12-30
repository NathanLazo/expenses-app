"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

/** Enlace que abre la página con su formulario de alta: `/income?nuevo=1`. */
export const createHref = (href: string) => `${href}?nuevo=1`;

/** Abre el formulario si se llegó con `?nuevo=1` y limpia la dirección, para que
 *  recargar no lo vuelva a abrir. */
export function useCreateParam(onCreate: () => void) {
  const router = useRouter();
  const pathname = usePathname();
  const wantsNew = useSearchParams().has("nuevo");
  const latest = useRef(onCreate);

  useEffect(() => {
    latest.current = onCreate;
  });

  useEffect(() => {
    if (!wantsNew) return;
    latest.current();
    router.replace(pathname, { scroll: false });
  }, [wantsNew, pathname, router]);
}
