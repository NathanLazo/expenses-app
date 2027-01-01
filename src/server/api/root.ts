import { createCallerFactory, createTRPCRouter } from "~/server/api/trpc";
import { useAccount } from "./routers/account";
import { useAnalytics } from "./routers/analytics";
import { useBilling } from "./routers/billing";
import { useCalendar } from "./routers/calendar";
import { useCategories } from "./routers/categories";
import { useClients } from "./routers/clients";
import { useExpenses } from "./routers/expenses";
import { useIncomes } from "./routers/incomes";
import { useMembers } from "./routers/members";
import { useRecurring } from "./routers/recurring";
import { useSettings } from "./routers/settings";
import { useWorkspaces } from "./routers/workspaces";

/**
 * This is the primary router for your server.
 *
 * All routers added in /api/routers should be manually added here.
 */
export const appRouter = createTRPCRouter({
  useAccount,
  useWorkspaces,
  useMembers,
  useBilling,
  useSettings,
  useExpenses,
  useRecurring,
  useCalendar,
  useCategories,
  useIncomes,
  useClients,
  useAnalytics,
});

// export type definition of API
export type AppRouter = typeof appRouter;

/**
 * Create a server-side caller for the tRPC API.
 * @example
 * const trpc = createCaller(createContext);
 * const res = await trpc.post.all();
 *       ^? Post[]
 */
export const createCaller = createCallerFactory(appRouter);
