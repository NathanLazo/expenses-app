"use client";

import { useState } from "react";

/**
 * Conserva el último valor completo mientras llega el siguiente. Al cambiar de
 * periodo la consulta sigue mostrando los datos anteriores; así lo demás (los
 * días, los nombres) también espera y no se mezclan dos periodos.
 */
export function useSettled<T>(value: T, isSettled: boolean): T {
  const [kept, setKept] = useState(value);
  if (isSettled && kept !== value) setKept(value);
  return isSettled ? value : kept;
}
