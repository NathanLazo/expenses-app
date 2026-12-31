import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { AppShell } from "~/components/layout/app-shell";
import { WorkspaceProvider } from "~/components/workspace/workspace-provider";
import { auth } from "~/server/auth";
import { api, HydrateClient } from "~/trpc/server";

/**
 * Puerta de la app: sin sesión no se entra y sin espacio no hay nada que
 * mostrar. Es comodidad, no seguridad; cada procedimiento vuelve a comprobarlo.
 */
export default async function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  if (!(await auth())) redirect("/login");

  // Los ajustes viajan con el HTML: de ellos salen la moneda y el periodo, y sin
  // ellos la primera pintada mostraría otros.
  const [{ result, message }, cookieStore] = await Promise.all([
    api.useWorkspaces.getSession(),
    cookies(),
    api.useSettings.get.prefetch(),
  ]);
  if (!result) throw new Error(message);
  if (!result.current) redirect("/onboarding");

  return (
    <HydrateClient>
      <WorkspaceProvider
        initialSession={{ ...result, current: result.current }}
      >
        <AppShell
          isSidebarOpen={cookieStore.get("sidebar_state")?.value !== "false"}
        >
          {children}
        </AppShell>
      </WorkspaceProvider>
    </HydrateClient>
  );
}
