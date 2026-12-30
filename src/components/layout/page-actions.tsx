"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

export type PageAction = { label: string; onSelect: () => void };

type PageActionContextValue = {
  action: PageAction | null;
  setAction: (action: PageAction | null) => void;
};

const PageActionContext = createContext<PageActionContextValue | null>(null);

/** Comparte la acción principal de la página con el botón central de la barra
 *  móvil y con el atajo `N`. */
export function PageActionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [action, setAction] = useState<PageAction | null>(null);
  const value = useMemo(() => ({ action, setAction }), [action]);

  return (
    <PageActionContext.Provider value={value}>
      {children}
    </PageActionContext.Provider>
  );
}

function usePageActionContext() {
  const context = useContext(PageActionContext);
  if (!context) {
    throw new Error("Falta <PageActionProvider />");
  }
  return context;
}

export const usePageAction = () => usePageActionContext().action;

export function useRegisterPageAction(action: PageAction | undefined) {
  const { setAction } = usePageActionContext();
  const latest = useRef(action);

  useEffect(() => {
    latest.current = action;
  });

  // Sólo se vuelve a registrar si cambia el nombre: la función se lee de la
  // referencia, así que las páginas pueden pasar una nueva en cada render.
  const label = action?.label;
  useEffect(() => {
    if (!label) return;
    setAction({ label, onSelect: () => latest.current?.onSelect() });
    return () => setAction(null);
  }, [label, setAction]);
}
