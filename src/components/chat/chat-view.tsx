"use client";

import { useChat } from "@ai-sdk/react";
import { ArrowDown, SquarePen } from "lucide-react";
import { useReducedMotion } from "motion/react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

import {
  ChatComposer,
  type ChatDraft,
  type ComposerHandle,
} from "~/components/chat/chat-composer";
import { Greeting, Suggestions } from "~/components/chat/chat-empty";
import { ChatNotice } from "~/components/chat/chat-notice";
import { useChatSession } from "~/components/chat/chat-session";
import { ChatThread } from "~/components/chat/chat-thread";
import { useImageDrop } from "~/components/chat/use-image-drop";
import { Page } from "~/components/layout/page";
import { Button } from "~/components/ui/button";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import {
  dismissUnconfirmed,
  isDestructive,
  isPending,
  toolPartsOf,
  trimUnfinished,
} from "~/lib/chat-approvals";
import { receiveForChat } from "~/lib/chat-handoff";
import type { ChatUIMessage } from "~/lib/chat-types";
import { cn } from "~/lib/utils";

/** Un Enter que venía de mandar el mensaje no debe confirmar lo que acaba de
 *  aparecer. */
const SHORTCUT_DELAY_MS = 500;

const hasFinePointer = () => matchMedia("(pointer: fine)").matches;

export function ChatView() {
  const { chat, startOver } = useChatSession();
  const { messages, status, error } = useChat<ChatUIMessage>({
    chat,
    throttle: 50,
  });
  const { canWrite } = useWorkspace();
  const composer = useRef<ComposerHandle>(null);
  const [isDraftEmpty, setIsDraftEmpty] = useState(true);

  const isBusy = status === "submitted" || status === "streaming";
  const isEmpty = messages.length === 0;

  const pending = useMemo(
    () => toolPartsOf(messages.at(-1)).filter(isPending),
    [messages],
  );
  const reversible = pending.filter((part) => !isDestructive(part));
  const onlyPending = pending.length === 1 ? reversible[0] : undefined;
  const shortcutId =
    isDraftEmpty && onlyPending ? onlyPending.approval.id : null;

  const { boxRef, trackMove } = useGlide(isEmpty);
  const { lastTurnRef, endRef, isEndBelow, goToEnd } = useThreadScroll({
    messages,
    pendingCount: pending.length,
    boxRef,
  });

  const send = ({ text, files }: ChatDraft) => {
    trackMove();
    // Escribir en vez de confirmar suele ser una corrección: el mensaje nuevo
    // manda sobre lo que seguía pendiente.
    chat.messages = dismissUnconfirmed(chat.messages);
    void chat.sendMessage({
      text: text || "Registra el gasto de este ticket.",
      files,
    });
  };

  const answer = useCallback(
    (approvalId: string, isApproved: boolean) => {
      const card =
        document.activeElement?.closest<HTMLElement>("[data-approval]");
      void chat.addToolApprovalResponse({
        id: approvalId,
        approved: isApproved,
      });
      // El botón enfocado desaparece. Con el dedo no se enfoca el texto, porque
      // abriría el teclado.
      if (hasFinePointer()) composer.current?.focus();
      else card?.focus({ preventScroll: true });
    },
    [chat],
  );

  const answerAll = (isApproved: boolean) => {
    for (const { approval } of reversible) answer(approval.id, isApproved);
  };

  const appearedAt = useRef(0);
  useEffect(() => {
    appearedAt.current = performance.now();
  }, [shortcutId]);

  const retry = () => {
    if (toolPartsOf(chat.lastMessage).length > 0) {
      // Lo que ya se hizo se queda; sólo se vuelve a pedir lo que faltó.
      chat.messages = trimUnfinished(chat.messages);
      void chat.sendMessage();
    } else {
      void chat.regenerate();
    }
  };

  const beginAgain = () => {
    trackMove();
    const undo = startOver();
    if (hasFinePointer()) composer.current?.focus();
    toast("Empezaste otra conversación", {
      id: "chat-nueva",
      action: {
        label: "Deshacer",
        onClick: () => {
          trackMove();
          undo();
        },
      },
    });
  };

  // Lo que se escribió en la búsqueda global llega como si se mandara aquí.
  const receive = useRef<(text: string) => void>(undefined);
  useEffect(() => {
    receive.current = (text) => {
      if (isBusy || !canWrite) composer.current?.fill(text);
      else send({ text, files: [] });
    };
  });
  useEffect(() => receiveForChat((text) => receive.current?.(text)), []);

  useEffect(() => {
    if (hasFinePointer()) composer.current?.focus();
  }, []);

  const { isDropping, dropProps } = useImageDrop((files) =>
    composer.current?.addPhotos(files),
  );

  return (
    <Page
      title="Chat"
      isFlush
      controls={
        isEmpty ? null : (
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground relative max-md:size-8 max-md:after:absolute max-md:after:-inset-2"
            onClick={beginAgain}
          >
            <SquarePen />
            <span className="max-md:sr-only">Nueva conversación</span>
          </Button>
        )
      }
    >
      <div
        ref={settle}
        data-quiet
        {...(canWrite ? dropProps : null)}
        onKeyDown={(event) => {
          // Si algo abierto encima ya usó Escape, no era para la respuesta.
          if (event.key === "Escape" && isBusy && !event.defaultPrevented) {
            void chat.stop();
          }
        }}
        className={cn(
          "mx-auto flex w-full max-w-2xl flex-1 flex-col [--composer-space:calc(var(--tab-bar-height)+4.625rem)] md:[--composer-space:5.625rem]",
          isEmpty && "md:justify-center md:pb-[10svh]",
        )}
      >
        <p role="status" className="sr-only">
          {describe({ isBusy, messages, pendingCount: pending.length })}
        </p>

        {isEmpty ? (
          <Greeting className="flex flex-1 flex-col justify-center md:mb-8 md:flex-none" />
        ) : (
          <ChatThread
            messages={messages}
            isBusy={isBusy}
            pendingCount={pending.length}
            shortcutId={shortcutId}
            onAnswer={answer}
            bulkCount={reversible.length}
            onAnswerAll={answerAll}
            lastTurnRef={lastTurnRef}
            endRef={endRef}
            notice={
              error ? (
                <ChatNotice
                  error={error}
                  isWaiting={pending.length > 0}
                  onRetry={retry}
                  onStartOver={beginAgain}
                />
              ) : null
            }
          />
        )}

        <div
          ref={boxRef}
          className={cn(
            "bg-background relative z-10 pb-[calc(var(--tab-bar-height)+0.5rem)] md:pb-4",
            isEmpty
              ? "order-2 md:order-1"
              : "before:from-background sticky bottom-0 mt-4 before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-6 before:bg-linear-to-t before:to-transparent md:bottom-2",
          )}
        >
          {isEmpty ? null : (
            <Button
              variant="outline"
              size="icon"
              aria-label="Ir al final"
              // Escondido no se puede enfocar ni tocar.
              inert={!isEndBelow}
              onClick={goToEnd}
              className="bg-popover dark:bg-popover absolute -top-12 left-1/2 size-9 -translate-x-1/2 shadow-md transition-[opacity,translate,scale,background-color] duration-150 ease-out inert:translate-y-1 inert:opacity-0 motion-reduce:inert:translate-y-0"
            >
              <ArrowDown />
            </Button>
          )}
          <ChatComposer
            ref={composer}
            placeholder={
              !canWrite
                ? "Disponible con el plan activo"
                : pending.length > 0
                  ? "Escribe para cambiar algo"
                  : "Escribe o sube un ticket"
            }
            isBusy={isBusy}
            isDisabled={!canWrite}
            isDropping={isDropping}
            onSend={send}
            onStop={() => void chat.stop()}
            onEmptyEnter={() => {
              const elapsed = performance.now() - appearedAt.current;
              if (shortcutId && elapsed > SHORTCUT_DELAY_MS) {
                answer(shortcutId, true);
              }
            }}
            onEmptyChange={setIsDraftEmpty}
          />
        </div>

        {isEmpty && canWrite ? (
          <Suggestions
            onPhoto={() => composer.current?.pickPhoto()}
            onAsk={(text) => send({ text, files: [] })}
            className="order-1 mb-4 md:order-2 md:mt-2 md:mb-0"
          />
        ) : null}
      </div>
    </Page>
  );
}

/** Al abrir la pantalla todo está en su sitio; sólo entra animado lo que llega
 *  después. Medir obliga a calcular los estilos con lo que ya había. */
function settle(root: HTMLDivElement | null) {
  root?.getBoundingClientRect();
  root?.removeAttribute("data-quiet");
}

/** Lo que anuncia un lector de pantalla. */
function describe({
  isBusy,
  messages,
  pendingCount,
}: {
  isBusy: boolean;
  messages: ChatUIMessage[];
  pendingCount: number;
}) {
  if (isBusy) return "El asistente está respondiendo";
  const last = messages.at(-1);
  if (last?.role !== "assistant") return "";

  const text = last.parts.at(-1);
  return [
    text?.type === "text" ? text.text : "",
    pendingCount === 1
      ? "Falta tu confirmación."
      : pendingCount > 1
        ? `Faltan ${pendingCount} confirmaciones.`
        : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * El campo de texto es el mismo al empezar y durante la conversación: con el
 * primer mensaje baja del centro a su lugar en vez de saltar.
 */
function useGlide(isEmpty: boolean) {
  const boxRef = useRef<HTMLDivElement>(null);
  const from = useRef<number | null>(null);
  const reduceMotion = useReducedMotion();

  useLayoutEffect(() => {
    const box = boxRef.current;
    const top = from.current;
    from.current = null;
    if (!box || top === null || reduceMotion) return;

    // A medio camino mediría donde va, no a donde llega.
    box.getAnimations().forEach((animation) => animation.cancel());
    const offset = top - box.getBoundingClientRect().top;
    if (Math.abs(offset) < 1) return;
    box.animate(
      [{ transform: `translateY(${offset}px)` }, { transform: "none" }],
      {
        duration: 280,
        easing: getComputedStyle(box).getPropertyValue("--ease-drawer"),
      },
    );
  }, [isEmpty, reduceMotion]);

  return {
    boxRef,
    /** Se llama justo antes del cambio, para saber de dónde sale. */
    trackMove: () => {
      from.current = boxRef.current?.getBoundingClientRect().top ?? null;
    },
  };
}

function useThreadScroll({
  messages,
  pendingCount,
  boxRef,
}: {
  messages: ChatUIMessage[];
  pendingCount: number;
  boxRef: React.RefObject<HTMLDivElement | null>;
}) {
  const lastTurnRef = useRef<HTMLLIElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [isEndBelow, setIsEndBelow] = useState(false);
  const reduceMotion = useReducedMotion();
  const behavior = reduceMotion ? "instant" : "smooth";

  const question = messages.findLast(({ role }) => role === "user")?.id;

  // Lo recién enviado sube bajo el encabezado. Al volver a la pantalla se llega
  // directo a donde iba la conversación.
  const previous = useRef<string | null>(null);
  useEffect(() => {
    if (!question) return;
    lastTurnRef.current?.scrollIntoView({
      block: "start",
      behavior: previous.current ? behavior : "instant",
    });
    previous.current = question;
    // Sólo cuando cambia el turno, no la preferencia de movimiento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question]);

  // Una confirmación que quedó fuera de la vista detendría todo sin avisar. Si
  // son varias y caben, se ven completas, hasta los botones que las contestan
  // juntas; si no, se empieza por la primera.
  useEffect(() => {
    const turn = lastTurnRef.current;
    const first = turn?.querySelector("[data-approval=waiting]");
    if (pendingCount === 0 || !first || !boxRef.current) return;

    const last = turn?.querySelector("[data-bulk]") ?? first;
    const { scrollPaddingTop } = getComputedStyle(document.documentElement);
    const space =
      boxRef.current.getBoundingClientRect().top - parseFloat(scrollPaddingTop);
    const height =
      last.getBoundingClientRect().bottom - first.getBoundingClientRect().top;

    if (height <= space) last.scrollIntoView({ block: "nearest", behavior });
    else first.scrollIntoView({ block: "start", behavior });
  }, [pendingCount, behavior, boxRef]);

  useEffect(() => {
    const end = endRef.current;
    if (!end) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        const bottom = entry.rootBounds?.bottom ?? 0;
        setIsEndBelow(
          !entry.isIntersecting && entry.boundingClientRect.top >= bottom,
        );
      },
      { rootMargin: `0px 0px -${boxRef.current?.offsetHeight ?? 0}px 0px` },
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, [question, boxRef]);

  return {
    lastTurnRef,
    endRef,
    isEndBelow,
    goToEnd: () => {
      endRef.current?.scrollIntoView({ block: "end", behavior });
    },
  };
}
