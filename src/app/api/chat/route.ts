import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStaticToolUIPart,
  isStepCount,
  safeValidateUIMessages,
  smoothStream,
  streamText,
  toUIMessageStream,
} from "ai";

import { answeredCalls, closeOpenCalls } from "~/lib/chat-approvals";
import type { ChatErrorCode } from "~/lib/chat-errors";
import type { ChatMessagePart, ChatUIMessage } from "~/lib/chat-types";
import { AI_TURNS_PER_DAY } from "~/lib/plan";
import { buildInstructions } from "~/server/ai/instructions";
import { CHAT_MODEL } from "~/server/ai/model";
import { claimCall, takeTurn } from "~/server/ai/quota";
import { createChatTools, createToolApproval } from "~/server/ai/tools";
import { createCaller } from "~/server/api/root";
import { createTRPCContext } from "~/server/api/trpc";
import { isWorkspaceReceipt } from "~/server/blob";
import { deriveKey } from "~/server/derived-key";
import { isStalePage, STALE_PAGE_MESSAGE } from "~/server/workspace/viewer";

/** Leer un ticket y encadenar varias tools tarda más que una respuesta normal. */
export const maxDuration = 60;

/** El historial completo viaja en cada turno; esto le pone techo a su costo. */
const MAX_MESSAGES = 80;
const MAX_PHOTOS = 20;
const MAX_HISTORY_CHARS = 200_000;
const MAX_OUTPUT_TOKENS = 8_000;

const INLINE_IMAGE = /^data:image\/(jpeg|png|webp|heic|heif);base64,/;

const STATUS_BY_CODE: Record<Exclude<ChatErrorCode, "OFFLINE">, number> = {
  UNAUTHORIZED: 401,
  CONFLICT: 409,
  PAYMENT_REQUIRED: 402,
  VALIDATION_ERROR: 400,
  CONVERSATION_FULL: 413,
  LIMIT_REACHED: 429,
  INTERNAL_ERROR: 500,
};

/** Lo que manda la interfaz. Lo demás que admite el SDK no se reenvía al modelo:
 *  hay partes que también llevan una URL para descargar. */
const isExpected = (part: ChatMessagePart) =>
  part.type === "text" ||
  part.type === "file" ||
  part.type === "reasoning" ||
  part.type === "step-start" ||
  isStaticToolUIPart(part);

/** `message` está escrito para la persona: el chat lo enseña tal cual. */
const reject = (error: keyof typeof STATUS_BY_CODE, message: string) =>
  Response.json({ error, message }, { status: STATUS_BY_CODE[error] });

export async function POST(req: Request) {
  try {
    return await answer(req);
  } catch (error) {
    // Lo que falla aquí ocurre antes de llamar al modelo o a cualquier tool.
    console.error("[api/chat]", error);
    return reject("INTERNAL_ERROR", "Algo salió mal de nuestro lado.");
  }
}

async function answer(req: Request) {
  const context = await createTRPCContext({ headers: req.headers });
  const viewer = await context.getViewer();

  if (!viewer) return reject("UNAUTHORIZED", "Tu sesión terminó.");
  if (isStalePage(req.headers, viewer)) {
    return reject("CONFLICT", `${STALE_PAGE_MESSAGE}.`);
  }
  if (!viewer.access.canWrite) {
    return reject("PAYMENT_REQUIRED", "El espacio está en modo lectura.");
  }

  const body = (await req.json().catch(() => null)) as {
    messages?: unknown;
  } | null;
  const parsed = await safeValidateUIMessages<ChatUIMessage>({
    messages: body?.messages,
  });
  if (!parsed.success) {
    return reject("VALIDATION_ERROR", "No entendí ese mensaje.");
  }

  const messages = closeOpenCalls(
    parsed.data
      .filter((message) => message.role !== "system")
      .map((message) => ({
        ...message,
        parts: message.parts.filter(isExpected),
      })),
  );
  const parts = messages.flatMap((message) => message.parts);
  const photos = parts.flatMap((part) => (part.type === "file" ? [part] : []));

  if (
    messages.length > MAX_MESSAGES ||
    photos.length > MAX_PHOTOS ||
    parts.reduce(
      // Las fotos incrustadas pesan mucho como texto, pero no como contexto.
      (sum, part) =>
        sum +
        JSON.stringify(part.type === "file" ? { ...part, url: "" } : part)
          .length,
      0,
    ) > MAX_HISTORY_CHARS
  ) {
    return reject("CONVERSATION_FULL", "Esta conversación ya es muy larga.");
  }

  // Una URL cualquiera haría que el servidor la descargara para el modelo: sólo
  // pasan fotos subidas por este espacio o incrustadas en el mensaje.
  const hasForeignFile = photos.some(
    ({ url }) =>
      !INLINE_IMAGE.test(url) && !isWorkspaceReceipt(viewer.workspaceId, url),
  );
  if (hasForeignFile) {
    return reject("VALIDATION_ERROR", "Sólo puedo leer fotos de tickets.");
  }

  const isConfirmation = answeredCalls(messages).length > 0;
  if (!(await takeTurn(context.db, viewer, { isConfirmation }))) {
    return reject(
      "LIMIT_REACHED",
      `Llegaron al límite de ${AI_TURNS_PER_DAY} respuestas de hoy. Mañana seguimos.`,
    );
  }

  // Mismo contexto que la interfaz: las tools heredan sesión, espacio y permisos.
  const caller = createCaller(context);

  const result = streamText({
    model: CHAT_MODEL,
    instructions: await buildInstructions({ caller, viewer, messages }),
    messages: await convertToModelMessages(messages),
    tools: createChatTools({
      caller,
      timeZone: viewer.timeZone,
      claim: (toolCallId) =>
        claimCall(context.db, viewer.workspaceId, toolCallId),
    }),
    toolApproval: createToolApproval(caller),
    // Sólo se ejecuta lo que este servidor propuso: la firma ata la
    // confirmación a esa acción, con esos datos y en este espacio.
    experimental_toolApprovalSecret: deriveKey(
      `zen:chat-approvals:${viewer.workspaceId}`,
    ),
    stopWhen: isStepCount(8),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    abortSignal: req.signal,
    // Palabras completas y a ritmo parejo, llegue como llegue del proveedor.
    experimental_transform: smoothStream(),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      onError: (error) => {
        // El detalle del proveedor va al log, no a la pantalla.
        console.error("[api/chat]", error);
        return "Algo salió mal al generar la respuesta.";
      },
    }),
  });
}
