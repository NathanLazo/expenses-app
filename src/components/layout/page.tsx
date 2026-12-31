"use client";

import { ChevronRight, Lock, Plus } from "lucide-react";
import Link from "next/link";
import { createContext, useContext } from "react";

import { PeriodControl } from "~/components/common/period-control";
import {
  type PageAction,
  useRegisterPageAction,
} from "~/components/layout/page-actions";
import { Button } from "~/components/ui/button";
import { SidebarTrigger } from "~/components/ui/sidebar";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { cn } from "~/lib/utils";

type PageProps = {
  title: string;
  /** Página de la que cuelga ésta. */
  parent?: { title: string; href: string };
  /** Muestra el control de periodo en el encabezado. */
  hasPeriod?: boolean;
  /** La única acción principal. En el teléfono la ejecuta el botón central de
   *  la barra inferior. */
  action?: PageAction;
  /** Controles discretos del encabezado. */
  controls?: React.ReactNode;
  children: React.ReactNode;
  /** Ancho de lectura, para formularios. */
  isNarrow?: boolean;
  /** El contenido llega hasta el borde inferior y se encarga de no quedar bajo
   *  la barra del teléfono. */
  isFlush?: boolean;
  /** En la página del plan, el aviso de modo lectura repetiría lo mismo. */
  hidesPlanNotice?: boolean;
  className?: string;
};

const LoadingContext = createContext(false);

/**
 * Para `loading.tsx`: la misma pantalla sin datos. Se desmonta cuando llega la
 * página, así que su contenido no se puede tocar: nadie pierde lo que alcanzó a
 * escribir. El encabezado sí responde.
 */
export const LoadingScreen = ({ children }: { children: React.ReactNode }) => (
  <LoadingContext.Provider value={true}>{children}</LoadingContext.Provider>
);

/**
 * Página de la app: encabezado fijo de 52px y contenido. El nombre de la página
 * es la última miga; no se repite como título grande.
 */
export function Page({
  title,
  parent,
  hasPeriod,
  action,
  controls,
  children,
  isNarrow,
  isFlush,
  hidesPlanNotice,
  className,
}: PageProps) {
  const { canWrite } = useWorkspace();
  const isLoadingScreen = useContext(LoadingContext);
  useRegisterPageAction(action);

  return (
    <>
      <header className="page-header sticky top-0 z-10 flex shrink-0 items-center gap-2 px-4 md:top-2 md:pr-4 md:pl-2">
        <SidebarTrigger className="text-muted-foreground hidden md:inline-flex" />

        <div className="flex min-w-0 items-center gap-1">
          {parent ? (
            <>
              <Link
                href={parent.href}
                className="text-title text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 rounded-sm transition-colors duration-150 outline-none focus-visible:ring-[3px]"
              >
                {parent.title}
              </Link>
              <ChevronRight
                aria-hidden
                className="text-muted-foreground size-3.5 shrink-0"
              />
            </>
          ) : null}
          <h1 className="text-title truncate font-medium">{title}</h1>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-2 pl-2">
          {controls}
          {hasPeriod ? <PeriodControl /> : null}
          {action && canWrite ? (
            <Button
              size="sm"
              className="hidden md:inline-flex"
              onClick={() => action.onSelect()}
            >
              <Plus />
              {action.label}
            </Button>
          ) : null}
        </div>
      </header>

      <main
        id="contenido"
        tabIndex={-1}
        // `isolate`: los tooltips de las gráficas usan z-index altos y no deben
        // montarse sobre el encabezado.
        className={cn(
          "@container isolate flex flex-1 flex-col px-4 pt-2 outline-none md:px-6 md:pt-4",
          isFlush ? "pb-0" : "pb-28 md:pb-10",
        )}
      >
        <div
          inert={isLoadingScreen}
          className={cn(
            "mx-auto flex w-full flex-1 flex-col",
            isNarrow ? "max-w-3xl" : "max-w-6xl",
            className,
          )}
        >
          {canWrite || hidesPlanNotice ? null : <ReadOnlyNotice />}
          {children}
        </div>
      </main>
    </>
  );
}

function ReadOnlyNotice() {
  const { isOwner } = useWorkspace();

  return (
    <div
      role="status"
      className="bg-muted text-ui mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg px-4 py-3"
    >
      <Lock className="text-muted-foreground size-4 shrink-0" />
      <p className="min-w-0 flex-1 basis-60">
        <span className="font-medium">El espacio está en modo lectura.</span>{" "}
        <span className="text-muted-foreground">
          {isOwner
            ? "Puedes ver y descargar todo, pero no registrar."
            : "Pide a quien lo creó que active el plan."}
        </span>
      </p>
      {isOwner ? (
        <Button asChild size="sm">
          <Link href="/settings/billing">Activar plan</Link>
        </Button>
      ) : null}
    </div>
  );
}
