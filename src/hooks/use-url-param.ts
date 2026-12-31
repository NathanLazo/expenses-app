"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

/** Atiende una sola vez un parámetro con el que se llegó y limpia la dirección,
 *  para que recargar no lo repita. */
export function useUrlParam(
  name: string,
  onArrive: (value: string, params: URLSearchParams) => void,
) {
  const params = useSearchParams();
  const latest = useRef(onArrive);

  useEffect(() => {
    latest.current = onArrive;
  });

  useEffect(() => {
    // De la dirección real: si este efecto se repite, ya no lo encuentra.
    const current = new URLSearchParams(window.location.search);
    const value = current.get(name);
    if (value === null) return;
    window.history.replaceState(null, "", window.location.pathname);
    latest.current(value, current);
  }, [name, params]);
}
