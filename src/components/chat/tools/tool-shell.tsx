"use client";

import {
  Check,
  Loader2,
  type LucideIcon,
  Minus,
  TriangleAlert,
} from "lucide-react";
import type Link from "next/link";

import { Kbd } from "~/components/common/kbd";
import { TextLink } from "~/components/common/text-link";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

/** Lo que el asistente consulta, en una línea: en presente mientras busca y en
 *  pasado cuando ya no hay nada más que enseñar. */
export function StatusLine({
  icon: Icon,
  children,
  isRunning = false,
}: {
  icon: LucideIcon;
  children: string;
  isRunning?: boolean;
}) {
  return (
    <p className="chat-enter text-muted-foreground text-ui flex min-h-6 items-center gap-2">
      <Icon aria-hidden className="size-4 shrink-0" />
      <span className={cn(isRunning && "text-shimmer")}>{children}</span>
    </p>
  );
}

/** Tarjeta con un resultado. */
export function ResultCard({
  title,
  aside,
  children,
  footer,
}: {
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className="surface chat-enter @container overflow-hidden"
    >
      <header className="text-ui flex min-h-10 items-center justify-between gap-4 px-4">
        <h3 className="font-medium">{title}</h3>
        {aside ? (
          <p className="text-muted-foreground truncate tabular-nums">{aside}</p>
        ) : null}
      </header>
      {children}
      {footer ? (
        <footer className="text-ui flex min-h-10 items-center border-t px-4">
          {footer}
        </footer>
      ) : null}
    </section>
  );
}

/** Enlace a la pantalla donde sigue lo que enseña una tarjeta. */
export function CardLink({
  className,
  ...props
}: React.ComponentProps<typeof Link>) {
  return (
    <TextLink className={cn("text-ui font-normal", className)} {...props} />
  );
}

export type CallPhase =
  | "waiting"
  /** Confirmada; sale cuando se contesten las demás. */
  | "queued"
  | "running"
  | "done"
  | "denied"
  | "failed"
  /** La respuesta se cortó: no se sabe si alcanzó a hacerse. */
  | "unknown";

export type ActionCopy = {
  title: string;
  confirm: string;
  dismiss: string;
  /** Mientras el modelo escribe lo que propone. */
  preparing: string;
  running: string;
  done: string;
  denied: string;
  failed: string;
  /** Dónde se comprueba. */
  href: string;
  link: string;
};

type ApprovalCardProps = {
  copy: ActionCopy;
  phase: CallPhase;
  /** Por qué falló, en palabras del servidor. */
  problem?: string;
  isDestructive: boolean;
  /** Es la única por confirmar: su botón es el principal. */
  isOnly: boolean;
  /** Enter la confirma. */
  hasShortcut: boolean;
  onAnswer: (isApproved: boolean) => void;
  children: React.ReactNode;
};

/**
 * Acción que el asistente propone. Mide lo mismo antes y después de confirmar:
 * sólo cambia su pie.
 */
export function ApprovalCard({
  copy,
  phase,
  problem,
  isDestructive,
  isOnly,
  hasShortcut,
  onAnswer,
  children,
}: ApprovalCardProps) {
  return (
    <section
      aria-label={copy.title}
      data-approval={phase}
      tabIndex={-1}
      className="surface chat-enter @container scroll-mb-[calc(var(--composer-space)-4rem)] overflow-hidden outline-none"
    >
      <h3 className="text-ui text-muted-foreground px-4 pt-3">{copy.title}</h3>
      <div
        className={cn(
          "transition-opacity duration-150",
          (phase === "denied" || phase === "failed") && "opacity-60",
        )}
      >
        {children}
      </div>

      <footer
        key={phase}
        className="fade-enter text-ui flex min-h-14 items-center gap-2 border-t px-4 py-2 @md:min-h-12"
      >
        {phase === "waiting" ? (
          <div className="grid w-full grid-cols-2 gap-2 @md:flex @md:justify-end">
            <Button
              variant="ghost"
              size="sm"
              className="h-10 @md:h-8"
              onClick={() => onAnswer(false)}
            >
              {copy.dismiss}
            </Button>
            <Button
              size="sm"
              variant={
                isDestructive ? "destructive" : isOnly ? "default" : "outline"
              }
              className="h-10 @md:h-8"
              onClick={() => onAnswer(true)}
            >
              {copy.confirm}
              {hasShortcut ? (
                <Kbd
                  aria-hidden
                  className="-mr-1 hidden border-current/30 bg-transparent text-current pointer-fine:inline-flex"
                >
                  ↵
                </Kbd>
              ) : null}
            </Button>
          </div>
        ) : (
          <Outcome copy={copy} phase={phase} problem={problem} />
        )}
      </footer>
    </section>
  );
}

function Outcome({
  copy,
  phase,
  problem,
}: {
  copy: ActionCopy;
  phase: Exclude<CallPhase, "waiting">;
  problem?: string;
}) {
  switch (phase) {
    case "queued":
      return (
        <p className="text-muted-foreground flex items-center gap-2">
          <Check aria-hidden className="size-4 shrink-0" />
          Lista. Falta contestar lo demás.
        </p>
      );
    case "running":
      return (
        <p className="text-muted-foreground flex items-center gap-2">
          <Loader2
            aria-hidden
            className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
          />
          {copy.running}
        </p>
      );
    case "done":
      return (
        <>
          <p className="flex min-w-0 flex-1 items-center gap-2">
            <Check aria-hidden className="text-success size-4 shrink-0" />
            {copy.done}
          </p>
          <CardLink href={copy.href}>{copy.link}</CardLink>
        </>
      );
    case "denied":
      return (
        <p className="text-muted-foreground flex items-center gap-2">
          <Minus aria-hidden className="size-4 shrink-0" />
          {copy.denied}
        </p>
      );
    case "failed":
      return (
        <p className="text-destructive flex items-center gap-2">
          <TriangleAlert aria-hidden className="size-4 shrink-0" />
          {problem ?? copy.failed}
        </p>
      );
    case "unknown":
      return (
        <>
          <p className="flex min-w-0 flex-1 items-start gap-2 text-pretty">
            <TriangleAlert
              aria-hidden
              className="text-muted-foreground mt-0.5 size-4 shrink-0"
            />
            Se cortó antes de saber si se hizo. Revísalo antes de repetirlo.
          </p>
          <CardLink href={copy.href} className="shrink-0">
            {copy.link}
          </CardLink>
        </>
      );
  }
}
