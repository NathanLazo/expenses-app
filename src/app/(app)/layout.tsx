import { redirect } from "next/navigation";

import { AppShell } from "~/components/layout/app-shell";
import { WorkspaceProvider } from "~/components/workspace/workspace-provider";
import { auth } from "~/server/auth";
import { api } from "~/trpc/server";

/**
 * Puerta de la app: sin sesión no se entra y sin espacio no hay nada que
 * mostrar. Es comodidad, no seguridad; cada procedimiento vuelve a comprobarlo.
 */
export default async function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  if (!(await auth())) redirect("/login");

  const { result, message } = await api.useWorkspaces.getSession();
  if (!result) throw new Error(message);
  if (!result.current) redirect("/onboarding");

  return (
    <WorkspaceProvider initialSession={{ ...result, current: result.current }}>
      <AppShell>{children}</AppShell>
    </WorkspaceProvider>
  );
}
