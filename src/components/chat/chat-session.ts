"use client";

import { Chat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useSyncExternalStore } from "react";

import { useWorkspace } from "~/components/workspace/workspace-provider";
import {
  answeredCalls,
  canContinue,
  reopenConfirmed,
  settleTurn,
} from "~/lib/chat-approvals";
import { type ChatRejection, rejectionOf } from "~/lib/chat-errors";
import type { ChatUIMessage } from "~/lib/chat-types";
import { shownWorkspaceHeaders } from "~/lib/shown-workspace";
import { api } from "~/trpc/react";

type ChatInstance = Chat<ChatUIMessage>;

const OFFLINE: ChatRejection = {
  error: "OFFLINE",
  message: "No hay conexión a internet.",
};

function createChat(onSettled: () => void): ChatInstance {
  /** Lo confirmado que salió en el turno en curso. */
  let sent: ReadonlySet<string> = new Set<string>();

  const chat: ChatInstance = new Chat<ChatUIMessage>({
    transport: new DefaultChatTransport({
      api: "/api/chat",
      headers: shownWorkspaceHeaders,
      prepareSendMessagesRequest: ({ messages }) => {
        sent = new Set(answeredCalls(messages));
        return { body: { messages } };
      },
      fetch: async (input, init) => {
        // Sin red no sale nada: se trata como un rechazo y no como un turno que
        // pudo haberse ejecutado.
        if (!navigator.onLine) throw new Error(JSON.stringify(OFFLINE));
        return fetch(input, init);
      },
    }),
    sendAutomaticallyWhen: canContinue,
    onError: (error) => {
      if (rejectionOf(error)) chat.messages = reopenConfirmed(chat.messages);
    },
    onFinish: ({ isAbort, isError }) => {
      chat.messages = settleTurn(chat.messages, {
        wasSent: sent,
        isCut: isAbort || isError,
      });
      // También después de detenerlo o de un error: pudo alcanzar a escribir.
      onSettled();
    },
  });

  return chat;
}

/**
 * La conversación vive en el módulo y no en la pantalla: al cambiar de sección
 * la respuesta sigue llegando y al volver está todo. No se guarda en ningún
 * lado, y cambiar de espacio o de cuenta recarga la página.
 */
let session: { workspaceId: string; chat: ChatInstance } | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useChatSession() {
  const { workspace } = useWorkspace();
  const utils = api.useUtils();
  const onSettled = () => void utils.invalidate();

  const read = () => {
    // El servidor atiende a muchas personas: ahí nada se guarda en el módulo.
    if (typeof window === "undefined") return createChat(onSettled);
    if (session?.workspaceId !== workspace.id) {
      session = { workspaceId: workspace.id, chat: createChat(onSettled) };
    }
    return session.chat;
  };
  const chat = useSyncExternalStore(subscribe, read, read);

  const open = (next: ChatInstance) => {
    session = { workspaceId: workspace.id, chat: next };
    listeners.forEach((listener) => listener());
  };

  return {
    chat,
    /** Empieza de cero y devuelve cómo regresar a la conversación anterior. */
    startOver: () => {
      const previous = chat;
      void previous.stop();
      open(createChat(onSettled));
      return () => open(previous);
    },
  };
}
