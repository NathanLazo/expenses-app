"use client";

import {
  Camera,
  ChevronRight,
  type LucideIcon,
  Plus,
  Repeat2,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";

import { createHref } from "~/hooks/use-create-param";

const ZenStones = dynamic(
  () =>
    import("~/components/zen/zen-stones").then((module) => module.ZenStones),
  { ssr: false },
);

/** Las piedras caen una vez; al volver a Inicio ya están puestas. */
let hasFallen = false;

const ROW_CLASS =
  "hover:bg-accent/40 active:bg-accent/70 focus-visible:ring-ring/50 flex min-h-16 w-full items-center gap-4 px-4 py-2 text-left transition-colors duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-inset";

/**
 * Inicio de un espacio recién creado: los paneles en cero no dicen por dónde
 * empezar.
 */
export function StartPanel({
  canWrite,
  onCreate,
}: {
  canWrite: boolean;
  onCreate: () => void;
}) {
  const [isStill] = useState(hasFallen);
  useEffect(() => {
    hasFallen = true;
  }, []);

  return (
    <section
      aria-labelledby="empezar"
      className="mx-auto grid w-full max-w-4xl flex-1 content-start items-center gap-6 @3xl:grid-cols-2 @3xl:content-center @3xl:gap-12 @3xl:pb-[8svh]"
    >
      {/* En una pantalla baja, lo que importa son las tres opciones. */}
      <div className="hidden h-44 [mask-image:radial-gradient(closest-side,black_60%,transparent)] @3xl:order-last @3xl:h-96 [@media(min-height:42rem)]:block">
        <ZenStones count={3} isStill={isStill} />
      </div>

      <div className="min-w-0">
        <h2
          id="empezar"
          className="text-figure @md:text-heading font-medium text-balance"
        >
          {canWrite ? "Registra tu primer gasto" : "Todavía no hay gastos"}
        </h2>
        <p className="text-muted-foreground text-title mt-2 max-w-sm text-pretty">
          Aquí verás cuánto llevas, en qué se va y cuánto te queda.
        </p>

        {canWrite ? (
          <ul className="surface mt-6 divide-y overflow-hidden">
            <li>
              <button type="button" onClick={onCreate} className={ROW_CLASS}>
                <RowContent icon={Plus} title="Nuevo gasto">
                  Escribe el monto, la categoría y la fecha.
                </RowContent>
              </button>
            </li>
            <li>
              <Link href="/chat" className={ROW_CLASS}>
                <RowContent icon={Camera} title="Foto de un ticket">
                  El chat lee los datos y tú confirmas.
                </RowContent>
              </Link>
            </li>
            <li>
              <Link href={createHref("/subscriptions")} className={ROW_CLASS}>
                <RowContent icon={Repeat2} title="Nueva suscripción">
                  Lo que pagas cada mes se registra solo.
                </RowContent>
              </Link>
            </li>
          </ul>
        ) : null}
      </div>
    </section>
  );
}

function RowContent({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: string;
}) {
  return (
    <>
      <Icon aria-hidden className="text-muted-foreground size-5 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="text-ui block font-medium">{title}</span>
        <span className="text-muted-foreground block text-xs">{children}</span>
      </span>
      <ChevronRight
        aria-hidden
        className="text-muted-foreground size-4 shrink-0"
      />
    </>
  );
}
