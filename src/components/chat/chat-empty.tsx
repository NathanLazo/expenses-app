"use client";

import { Camera, ChartColumn, type LucideIcon, TrendingUp } from "lucide-react";
import dynamic from "next/dynamic";

import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

const ZenStones = dynamic(
  () =>
    import("~/components/zen/zen-stones").then((module) => module.ZenStones),
  { ssr: false },
);

export function Greeting({ className }: { className?: string }) {
  return (
    <div className={cn("chat-enter text-center", className)}>
      {/* En una pantalla baja, lo que importa es poder escribir. */}
      <div className="mx-auto hidden h-44 w-72 max-w-full [mask-image:radial-gradient(closest-side,black_60%,transparent)] [@media(min-height:42rem)]:block">
        <ZenStones count={3} isStill />
      </div>
      <h2 className="text-figure md:text-heading font-medium text-balance md:leading-10">
        ¿Qué registramos hoy?
      </h2>
      <p className="text-muted-foreground text-title mx-auto mt-2 max-w-sm text-pretty">
        Sube la foto de un ticket o cuéntamelo. Tú confirmas antes de guardar.
      </p>
    </div>
  );
}

export function Suggestions({
  onPhoto,
  onAsk,
  className,
}: {
  onPhoto: () => void;
  onAsk: (question: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap justify-center gap-2", className)}>
      <Suggestion icon={Camera} onSelect={onPhoto}>
        Foto de un ticket
      </Suggestion>
      <Suggestion
        icon={TrendingUp}
        onSelect={() => onAsk("¿Cómo voy en este periodo?")}
      >
        ¿Cómo voy?
      </Suggestion>
      <Suggestion
        icon={ChartColumn}
        onSelect={() => onAsk("¿En qué categorías gasto más?")}
      >
        ¿En qué gasto más?
      </Suggestion>
    </div>
  );
}

function Suggestion({
  icon: Icon,
  onSelect,
  children,
}: {
  icon: LucideIcon;
  onSelect: () => void;
  children: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={onSelect}
      className="text-ui h-10 md:h-9"
    >
      <Icon aria-hidden className="text-muted-foreground" />
      {children}
    </Button>
  );
}
