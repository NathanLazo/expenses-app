"use client";

import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import { toast } from "sonner";

import { useUrlParam } from "~/hooks/use-url-param";
import {
  rememberShownWorkspace,
  STALE_PAGE_PARAM,
} from "~/lib/shown-workspace";
import { api, type RouterOutputs } from "~/trpc/react";

export type SessionSnapshot = NonNullable<
  RouterOutputs["useWorkspaces"]["getSession"]["result"]
>;
export type CurrentWorkspace = NonNullable<SessionSnapshot["current"]>;

type WorkspaceContextValue = Omit<SessionSnapshot, "current"> & {
  workspace: CurrentWorkspace;
  /** Falso con la prueba vencida y sin plan: el espacio queda de sólo lectura. */
  canWrite: boolean;
  /** Dueña y administradores: ajustes del espacio, miembros e invitaciones. */
  canManage: boolean;
  isOwner: boolean;
  /** Hay más de una persona: vale la pena decir quién hizo qué. */
  isShared: boolean;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

/**
 * Quién usa la app y en qué espacio. El layout ya leyó la sesión para decidir si
 * deja pasar, así que esos datos entran como iniciales y la navegación nunca
 * aparece vacía; después React Query los mantiene al día.
 */
export function WorkspaceProvider({
  initialSession,
  children,
}: {
  initialSession: SessionSnapshot & { current: CurrentWorkspace };
  children: React.ReactNode;
}) {
  // El de la carga, aunque la sesión ya apunte a otro. Antes de que las
  // consultas de la pantalla salgan, que es en sus propios efectos.
  const [shownId] = useState(initialSession.current.id);
  useLayoutEffect(() => rememberShownWorkspace(shownId), [shownId]);
  useUrlParam(STALE_PAGE_PARAM, () =>
    toast.info(`Ahora estás en ${initialSession.current.name}`, {
      description: "Cambiaste de espacio en otra pestaña.",
    }),
  );

  const { data } = api.useWorkspaces.getSession.useQuery(undefined, {
    initialData: {
      result: initialSession,
      error: null,
      status: 200,
      message: "",
    },
  });

  const value = useMemo(() => {
    const { current, ...session } = data.result ?? initialSession;
    // Sin espacio, el siguiente render del layout manda a crear uno; mientras,
    // se conserva el último conocido para no desmontar la pantalla.
    const workspace = current ?? initialSession.current;

    return {
      ...session,
      workspace,
      canWrite: workspace.access.canWrite,
      canManage: workspace.role !== "MEMBER",
      isOwner: workspace.role === "OWNER",
      isShared:
        (session.workspaces.find(({ id }) => id === workspace.id)
          ?.memberCount ?? 1) > 1,
    };
  }, [data, initialSession]);

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error("useWorkspace debe usarse dentro de WorkspaceProvider");
  }
  return context;
}
