import { AuthScene, AuthSceneProvider } from "~/components/auth/auth-scene";
import { Brand } from "~/components/common/brand";

/**
 * Pantallas fuera de la app: acceso, bienvenida, invitaciones y avisos. El
 * contenido manda; la escena acompaña al lado y en el teléfono se queda en una
 * franja.
 */
export function SceneLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthSceneProvider>
      <div className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-cols-[minmax(28rem,1fr)_minmax(0,1.25fr)] lg:grid-rows-1">
        <div className="h-[30svh] min-h-44 border-b lg:order-last lg:h-auto lg:border-b-0 lg:border-l">
          <AuthScene className="lg:sticky lg:top-0 lg:h-dvh" />
        </div>
        <div className="flex flex-col px-6 py-6 sm:px-10 lg:py-8">
          <Brand />
          <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-start py-10 lg:justify-center">
            {children}
          </main>
        </div>
      </div>
    </AuthSceneProvider>
  );
}

export function SceneHeader({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <header className="space-y-2">
      <h1 className="text-heading leading-tight tracking-tight text-balance break-words">
        {title}
      </h1>
      <p className="text-muted-foreground text-pretty">{children}</p>
    </header>
  );
}
