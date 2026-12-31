import {
  defaultShouldDehydrateQuery,
  MutationCache,
  notifyManager,
  QueryCache,
  QueryClient,
} from "@tanstack/react-query";
import SuperJSON from "superjson";

import { gateFor } from "~/lib/api-errors";

// Por defecto avisa a la pantalla en un `setTimeout`: al guardar algo que ya se
// enseña como hecho, alcanzaría a verse un cuadro con el valor anterior.
notifyManager.setScheduler(queueMicrotask);

/** La sesión puede caducar con la app abierta. Se sale con una carga completa
 *  para no dejar en memoria datos de la cuenta anterior. */
function leaveIfGated(error: unknown) {
  if (typeof window === "undefined") return;
  const gate = gateFor(error);
  if (gate) window.location.assign(gate);
}

export const createQueryClient = () => {
  const queryClient: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError: leaveIfGated }),
    mutationCache: new MutationCache({
      onError: leaveIfGated,
      // Un gasto cambia la lista, los totales, los presupuestos y las gráficas.
      // Refrescar todo lo visible tras cada escritura evita llevar la cuenta de
      // qué depende de qué. No se espera, para no retener el formulario. Con
      // varias escrituras en camino sólo refresca la última: leer a la mitad
      // devolvería por un instante el valor anterior.
      onSettled: () => {
        if (queryClient.isMutating() === 1)
          void queryClient.invalidateQueries();
      },
    }),
    defaultOptions: {
      queries: {
        // With SSR, we usually want to set some default staleTime
        // above 0 to avoid refetching immediately on the client
        staleTime: 30 * 1000,
        retry: (failures, error) =>
          typeof window !== "undefined" && !gateFor(error) && failures < 2,
      },
      dehydrate: {
        serializeData: SuperJSON.serialize,
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) ||
          query.state.status === "pending",
      },
      hydrate: {
        deserializeData: SuperJSON.deserialize,
      },
    },
  });

  return queryClient;
};
