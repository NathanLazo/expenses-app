"use client";

import { useStones } from "~/components/auth/auth-scene";
import { SceneHeader, SceneLayout } from "~/components/auth/scene-layout";

type StatusScreenProps = {
  title: string;
  description: string;
  /** Cómo salir de aquí. */
  children: React.ReactNode;
};

/** Aviso a pantalla completa: lo que se buscaba no existe, falló o no hay red. */
export function StatusScreen(props: StatusScreenProps) {
  return (
    <SceneLayout>
      <Status {...props} />
    </SceneLayout>
  );
}

function Status({ title, description, children }: StatusScreenProps) {
  useStones(1);

  return (
    <div className="space-y-8">
      <SceneHeader title={title}>{description}</SceneHeader>
      <div className="space-y-3">{children}</div>
    </div>
  );
}
