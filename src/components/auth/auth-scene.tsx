"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { ZenStones } from "~/components/zen/zen-stones";
import { STONE_COUNT } from "~/components/zen/shader";

type AuthSceneValue = { count: number; setCount: (count: number) => void };

const AuthSceneContext = createContext<AuthSceneValue | null>(null);

/** La escena vive en el layout para que no se reinicie al pasar de la pantalla
 *  de acceso a la de bienvenida. */
export function AuthSceneProvider({ children }: { children: React.ReactNode }) {
  const [count, setCount] = useState(0);
  const value = useMemo(() => ({ count, setCount }), [count]);
  return (
    <AuthSceneContext.Provider value={value}>
      {children}
    </AuthSceneContext.Provider>
  );
}

function useAuthScene() {
  const context = useContext(AuthSceneContext);
  if (!context) throw new Error("Falta <AuthSceneProvider />");
  return context;
}

export function AuthScene({ className }: { className?: string }) {
  const { count } = useAuthScene();
  return <ZenStones count={count} className={className} />;
}

/** Cuántas piedras lleva la pila en esta pantalla. */
export function useStones(count: number) {
  const { setCount } = useAuthScene();
  useEffect(() => setCount(Math.min(count, STONE_COUNT)), [count, setCount]);
  return useCallback(() => setCount(STONE_COUNT), [setCount]);
}
