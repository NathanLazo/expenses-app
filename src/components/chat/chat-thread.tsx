"use client";

import { isStaticToolUIPart } from "ai";
import { useMemo } from "react";

import { AssistantMessage, UserMessage } from "~/components/chat/chat-message";
import type { Approvals } from "~/components/chat/tools/tool-part";
import { Button } from "~/components/ui/button";
import type { ChatUIMessage } from "~/lib/chat-types";
import { cn } from "~/lib/utils";

type Turn = {
  id: string;
  question: ChatUIMessage | null;
  answers: ChatUIMessage[];
};

function groupTurns(messages: ChatUIMessage[]) {
  const turns: Turn[] = [];
  for (const message of messages) {
    const last = turns.at(-1);
    if (message.role === "user" || !last) {
      const isUser = message.role === "user";
      turns.push({
        id: message.id,
        question: isUser ? message : null,
        answers: isUser ? [] : [message],
      });
    } else {
      last.answers.push(message);
    }
  }
  return turns;
}

/** Algo en pantalla ya dice en qué va la respuesta. */
function showsProgress(message: ChatUIMessage | undefined) {
  if (message?.role !== "assistant") return false;
  const isCallRunning = message.parts.some(
    (part) =>
      isStaticToolUIPart(part) &&
      (part.state === "input-streaming" ||
        part.state === "input-available" ||
        (part.state === "approval-responded" && part.approval.approved)),
  );
  const last = message.parts.at(-1);
  return isCallRunning || (last?.type === "text" && last.text.trim() !== "");
}

type ChatThreadProps = Approvals & {
  messages: ChatUIMessage[];
  isBusy: boolean;
  /** Cuántas se pueden contestar de una vez. */
  bulkCount: number;
  onAnswerAll: (isApproved: boolean) => void;
  /** Aviso de lo que salió mal, al final de la conversación. */
  notice: React.ReactNode;
  lastTurnRef: React.Ref<HTMLLIElement>;
  endRef: React.Ref<HTMLDivElement>;
};

/**
 * La conversación por turnos. El último ocupa el alto disponible: el mensaje
 * recién enviado sube bajo el encabezado y la respuesta crece hacia abajo sin
 * empujar nada.
 */
export function ChatThread({
  messages,
  isBusy,
  bulkCount,
  onAnswerAll,
  notice,
  lastTurnRef,
  endRef,
  ...approvals
}: ChatThreadProps) {
  const turns = useMemo(() => groupTurns(messages), [messages]);
  const isThinking = isBusy && !showsProgress(messages.at(-1));

  return (
    <ol aria-label="Conversación" className="flex flex-col gap-8">
      {turns.map(({ id, question, answers }, index) => {
        const isLast = index === turns.length - 1;
        return (
          <li
            key={id}
            ref={isLast ? lastTurnRef : undefined}
            className={cn(
              "space-y-6",
              isLast &&
                "min-h-[calc(100svh-var(--page-top)-var(--composer-space))]",
            )}
          >
            {question ? <UserMessage message={question} /> : null}
            {answers.map((message) => (
              <AssistantMessage
                key={message.id}
                message={message}
                isWriting={isBusy && message === messages.at(-1)}
                {...approvals}
              />
            ))}

            {isLast ? (
              <>
                {isThinking ? (
                  <p className="fade-enter text-title leading-6 delay-150">
                    <span className="text-shimmer">Pensando</span>
                  </p>
                ) : null}

                {bulkCount > 1 ? (
                  <div
                    data-bulk
                    className="fade-enter flex scroll-mb-[calc(var(--composer-space)-4rem)] flex-wrap justify-end gap-2"
                  >
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-10 md:h-8"
                      onClick={() => onAnswerAll(false)}
                    >
                      Descartar todo
                    </Button>
                    <Button
                      size="sm"
                      className="h-10 md:h-8"
                      onClick={() => onAnswerAll(true)}
                    >
                      Confirmar los {bulkCount}
                    </Button>
                  </div>
                ) : null}

                {notice}
                <div ref={endRef} aria-hidden className="h-px" />
              </>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
