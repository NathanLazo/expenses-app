"use client";

import { useSyncExternalStore } from "react";

import { civilToday } from "~/lib/civil-date";

/** Una app instalada pasa días abierta: al volver a ella hay que recalcular. */
function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, 60_000);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
}

/** Qué día es en la zona del espacio. Cambia solo a medianoche. */
export function useToday(timeZone: string | null) {
  const read = () => civilToday(timeZone);
  return useSyncExternalStore(subscribe, read, read);
}
