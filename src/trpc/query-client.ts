import {
  defaultShouldDehydrateQuery,
  MutationCache,
  notifyManager,
  QueryClient,
} from "@tanstack/react-query";
import SuperJSON from "superjson";

// Por defecto avisa a la pantalla en un `setTimeout`: al guardar algo que ya se
// enseña como hecho, alcanzaría a verse un cuadro con el valor anterior.
notifyManager.setScheduler(queueMicrotask);

export const createQueryClient = () => {
  const queryClient: QueryClient = new QueryClient({
    mutationCache: new MutationCache({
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
        retry: (failures) => typeof window !== "undefined" && failures < 2,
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
