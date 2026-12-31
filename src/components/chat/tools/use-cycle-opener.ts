"use client";

import { usePeriod } from "~/components/providers/period-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import { civilParts } from "~/lib/civil-date";
import { buildCycleSeries } from "~/lib/cycles";

/**
 * Las tarjetas enlazan a pantallas que enseñan un periodo completo. Devuelve
 * cómo dejarlas en el mismo que la tarjeta, o `null` si el rango que consultó
 * el asistente no es un periodo. Sin rango, es el vigente.
 */
export function useCycleOpener({
  from,
  to,
}: { from?: string; to?: string } = {}): (() => void) | null {
  const { today, setPeriod, goToCurrent } = usePeriod();
  const { cycleStartDay, timeZone } = useAppSettings();

  if (!from && !to) return goToCurrent;
  if (!from || !to) return null;

  const { month, year } = civilParts(from);
  const [cycle] = buildCycleSeries(cycleStartDay, {
    count: 1,
    anchor: { month, year },
    timeZone,
    today,
  });
  if (cycle?.startsOn !== from || cycle.endsOn !== to || from > today) {
    return null;
  }
  return () => setPeriod(month, year);
}
