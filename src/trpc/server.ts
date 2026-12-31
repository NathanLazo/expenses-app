import "server-only";

import { createHydrationHelpers } from "@trpc/react-query/rsc";
import { headers } from "next/headers";
import { cache, createElement, Fragment, type ReactNode } from "react";

import { createCaller, type AppRouter } from "~/server/api/root";
import { createTRPCContext } from "~/server/api/trpc";
import { createQueryClient } from "./query-client";

/**
 * This wraps the `createTRPCContext` helper and provides the required context for the tRPC API when
 * handling a tRPC call from a React Server Component.
 */
const createContext = cache(async () => {
  const heads = new Headers(await headers());
  heads.set("x-trpc-source", "rsc");

  return createTRPCContext({
    headers: heads,
  });
});

const getQueryClient = cache(createQueryClient);
const caller = createCaller(createContext);

const helpers = createHydrationHelpers<AppRouter>(caller, getQueryClient);

export const api = helpers.trpc;

/**
 * Entrega al navegador lo que se consultó en el servidor.
 *
 * Next pone lo que devuelve cada página junto a sus estilos, como hermanos. Si
 * ese lugar lo ocupa un componente de cliente que todavía no llega, React 19.2
 * olvida su posición al reanudar y todos los `useId` de adentro salen distintos
 * de los del servidor. El fragmento con clave ocupa el lugar y nunca espera.
 */
export function HydrateClient({ children }: { children: ReactNode }) {
  return createElement(
    Fragment,
    { key: "datos" },
    createElement(helpers.HydrateClient, null, children),
  );
}
