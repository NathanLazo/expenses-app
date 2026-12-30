"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

import { useAppSettings } from "~/hooks/use-app-settings";
import { useToday } from "~/hooks/use-today";
import { type CivilDate, civilDate, civilParts } from "~/lib/civil-date";
import { buildCycleSeries, type CycleWindow } from "~/lib/cycles";

type Anchor = { month: number; year: number };

type PeriodContextValue = CycleWindow & {
  /** El ciclo anterior, contra el que se compara. */
  previous: CycleWindow;
  /** Hoy en la zona del espacio. */
  today: CivilDate;
  /** Días que faltan contando hoy. */
  daysLeft: number;
  isCurrentPeriod: boolean;
  /** True cuando el periodo seleccionado ya pasó y puede avanzar. */
  canGoForward: boolean;
  /** Ancla del ciclo vigente: el último que se puede elegir. */
  latest: Anchor;
  setPeriod: (month: number, year: number) => void;
  goToPrevious: () => void;
  goToNext: () => void;
  goToCurrent: () => void;
};

const PeriodContext = createContext<PeriodContextValue | null>(null);

/**
 * Periodo compartido por todas las pantallas. No es un mes calendario: es el
 * ciclo que arranca en el día de corte configurado, así que con corte el día 15
 * va del 15 al 14 del mes siguiente. Los límites se calculan con la zona horaria
 * del espacio, igual que en el servidor.
 *
 * El ancla se guarda como `null` mientras nadie navegue, para que el periodo
 * vigente siga al calendario sin sincronizar estado después del montaje.
 */
export function PeriodProvider({ children }: { children: React.ReactNode }) {
  const { cycleStartDay, timeZone } = useAppSettings();
  const today = useToday(timeZone);
  const [anchor, setAnchor] = useState<Anchor | null>(null);

  const setPeriod = useCallback((month: number, year: number) => {
    setAnchor({ month, year });
  }, []);

  const value = useMemo<PeriodContextValue>(() => {
    const options = { timeZone, today };
    const [latest] = buildCycleSeries(cycleStartDay, { ...options, count: 1 });
    const [previous, cycle] = buildCycleSeries(cycleStartDay, {
      ...options,
      count: 2,
      anchor: anchor ?? undefined,
    });
    if (!latest || !previous || !cycle) {
      throw new Error("No se pudo calcular el periodo");
    }

    const shift = (delta: number) => {
      const next = civilParts(civilDate(cycle.year, cycle.month + delta, 1));
      setAnchor({ month: next.month, year: next.year });
    };

    return {
      ...cycle,
      previous,
      today,
      daysLeft: cycle.totalDays - cycle.daysElapsed,
      isCurrentPeriod: cycle.startsOn === latest.startsOn,
      canGoForward: cycle.startsOn < latest.startsOn,
      latest: { month: latest.month, year: latest.year },
      setPeriod,
      goToPrevious: () => shift(-1),
      goToNext: () => shift(1),
      goToCurrent: () => setAnchor(null),
    };
  }, [anchor, cycleStartDay, setPeriod, timeZone, today]);

  return (
    <PeriodContext.Provider value={value}>{children}</PeriodContext.Provider>
  );
}

export function usePeriod() {
  const context = useContext(PeriodContext);
  if (!context) {
    throw new Error("usePeriod debe usarse dentro de <PeriodProvider />");
  }
  return context;
}
