import {
  isStaticToolUIPart,
  lastAssistantMessageIsCompleteWithApprovalResponses,
} from "ai";

import type { ChatMessagePart, ChatUIMessage } from "~/lib/chat-types";

/**
 * Una llamada a una tool sin resultado tumba el turno entero en el SDK, así que
 * el historial se cierra aquí antes de volver a salir. Los textos los lee el
 * modelo en lugar del resultado.
 */
export type ToolPart = Exclude<
  Extract<ChatMessagePart, { toolCallId: string }>,
  { type: "dynamic-tool" }
>;

/** El usuario siguió escribiendo: suele venir una corrección detrás. */
const DISMISSED =
  "El usuario escribió otro mensaje en vez de confirmar, así que la acción no se ejecutó. Toma en cuenta lo que acaba de decir y vuelve a proponerla si sigue teniendo sentido.";

const INTERRUPTED = "La llamada se interrumpió y no dio resultado.";

const UNKNOWN_RESULT =
  "La conexión se cortó después de que el usuario confirmó, así que no se sabe si la acción se ejecutó. Antes de volver a proponerla, búscala con las herramientas de consulta. Si ya está hecha, dilo y no la repitas.";

/** Se confirmó, pero la respuesta se cortó antes de saber si se hizo. */
export const isUnknownResult = (part: ToolPart) =>
  part.state === "output-error" && part.errorText === UNKNOWN_RESULT;

const isApproved = (part: ToolPart) =>
  part.state === "approval-responded" && part.approval.approved;

/** Espera un botón. Lo que el servidor rechaza solo nunca llega a pedirlo. */
export const isPending = (
  part: ToolPart,
): part is Extract<ToolPart, { state: "approval-requested" }> =>
  part.state === "approval-requested" && !part.approval.isAutomatic;

/** No se puede deshacer: nunca se confirma con Enter ni en grupo. */
export const isDestructive = (part: ToolPart) =>
  part.type === "tool-deleteExpense" || part.type === "tool-deleteIncome";

const isAnswered = (part: ToolPart) =>
  part.state === "approval-responded" && !part.approval.isAutomatic;

export const toolPartsOf = (message: ChatUIMessage | undefined): ToolPart[] =>
  message?.role === "assistant" ? message.parts.filter(isStaticToolUIPart) : [];

// El cambio de estado deja una combinación que sí existe en el tipo, pero
// TypeScript ya no sabe a cuál de todas las tools corresponde.
const patch = (part: ToolPart, next: object) =>
  ({ ...part, ...next }) as unknown as ToolPart;

const fail = (part: ToolPart, errorText: string) =>
  patch(part, { state: "output-error", errorText });

const deny = (part: ToolPart, reason?: string) =>
  patch(part, {
    state: "output-denied",
    approval: {
      ...("approval" in part ? part.approval : undefined),
      approved: false,
      ...(reason ? { reason } : {}),
    },
  });

/** Vuelve a pedir la confirmación: la acción no llegó a ejecutarse. */
const reopen = (part: ToolPart) => {
  if (part.state !== "approval-responded") return part;
  const { id, signature } = part.approval;
  return patch(part, {
    state: "approval-requested",
    approval: { id, ...(signature ? { signature } : {}) },
  });
};

/** Aplica `change` a cada llamada; `null` la quita. Sin cambios devuelve el
 *  mismo arreglo, para no provocar un render de más. */
function mapCalls(
  messages: ChatUIMessage[],
  change: (part: ToolPart, isLast: boolean) => ToolPart | null,
): ChatUIMessage[] {
  let hasChanges = false;

  const next = messages.map((message, index) => {
    if (message.role !== "assistant") return message;

    let isTouched = false;
    const parts = message.parts.flatMap((part): ChatMessagePart[] => {
      if (!isStaticToolUIPart(part)) return [part];
      const changed = change(part, index === messages.length - 1);
      if (changed !== part) isTouched = true;
      return changed ? [changed] : [];
    });

    if (!isTouched) return message;
    hasChanges = true;
    return { ...message, parts };
  });

  return hasChanges ? next : messages;
}

/** Un mensaje nuevo manda sobre lo que seguía sin confirmar. */
export const dismissUnconfirmed = (messages: ChatUIMessage[]) =>
  mapCalls(messages, (part) => {
    if (part.state === "approval-requested" || isApproved(part)) {
      return deny(part, DISMISSED);
    }
    return part.state === "approval-responded" ? deny(part) : part;
  });

/** La ruta rechazó el turno antes de ejecutar nada. */
export const reopenConfirmed = (messages: ChatUIMessage[]) =>
  mapCalls(messages, (part, isLast) =>
    isLast && isApproved(part) ? reopen(part) : part,
  );

/**
 * Cierra lo que quedó abierto al terminar una respuesta, completa o no. Lo que
 * se confirmó y ya había salido tiene resultado desconocido; lo que se confirmó
 * mientras el modelo seguía escribiendo no llegó a salir.
 */
export const settleTurn = (
  messages: ChatUIMessage[],
  { wasSent, isCut }: { wasSent: ReadonlySet<string>; isCut: boolean },
) =>
  mapCalls(messages, (part, isLast) => {
    if (!isLast) return part;
    if (part.state === "input-streaming") return null;
    if (part.state === "input-available") return fail(part, INTERRUPTED);
    if (!isApproved(part)) return part;
    if (wasSent.has(part.toolCallId)) return fail(part, UNKNOWN_RESULT);
    return isCut ? reopen(part) : part;
  });

/**
 * Lo mismo del lado del servidor, que no da por hecho que el historial llegue
 * bien cerrado. Lo contestado en el último mensaje se deja: es justo lo que este
 * turno debe ejecutar.
 */
export const closeOpenCalls = (messages: ChatUIMessage[]) =>
  mapCalls(messages, (part, isLast) => {
    if (part.state === "approval-requested") return deny(part, DISMISSED);
    if (part.state === "input-available") return fail(part, INTERRUPTED);
    if (part.state !== "approval-responded" || isLast) return part;
    return isApproved(part) ? fail(part, UNKNOWN_RESULT) : deny(part);
  });

/** Confirmaciones contestadas que siguen sin salir al servidor. */
export const answeredCalls = (messages: ChatUIMessage[]) =>
  toolPartsOf(messages.at(-1))
    .filter(isAnswered)
    .map((part) => part.toolCallId);

/** Contestadas todas las confirmaciones, el turno sigue solo. */
export const canContinue = ({ messages }: { messages: ChatUIMessage[] }) =>
  answeredCalls(messages).length > 0 &&
  lastAssistantMessageIsCompleteWithApprovalResponses({ messages });

/** Quita el texto que quedó a medias después de la última llamada. */
export function trimUnfinished(messages: ChatUIMessage[]): ChatUIMessage[] {
  const last = messages.at(-1);
  if (last?.role !== "assistant") return messages;
  const end = last.parts
    .map((part) => isStaticToolUIPart(part))
    .lastIndexOf(true);
  return end < 0
    ? messages
    : [
        ...messages.slice(0, -1),
        { ...last, parts: last.parts.slice(0, end + 1) },
      ];
}
