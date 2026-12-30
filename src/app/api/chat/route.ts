import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  safeValidateUIMessages,
  streamText,
  toUIMessageStream,
} from "ai";

import { dismissPendingApprovals } from "~/lib/chat-approvals";
import type { ChatUIMessage } from "~/lib/chat-types";
import { AI_TURNS_PER_DAY } from "~/lib/plan";
import { buildInstructions } from "~/server/ai/instructions";
import { takeTurn } from "~/server/ai/quota";
import { CHAT_TOOL_APPROVAL, createChatTools } from "~/server/ai/tools";
import { createCaller } from "~/server/api/root";
import { createTRPCContext } from "~/server/api/trpc";
import { isWorkspaceReceipt } from "~/server/blob";

/** Leer un ticket y encadenar varias tools tarda más que una respuesta normal. */
export const maxDuration = 60;

/**
 * Se resuelve por el AI Gateway de Vercel (`provider/modelo`), así que no hace
 * falta instalar el paquete del proveedor ni manejar su API key: en Vercel basta
 * con el OIDC del proyecto y en local con `AI_GATEWAY_API_KEY`.
 */
const MODEL = "spacexai/grok-4.7";

/** El historial completo viaja en cada turno; esto le pone techo a su costo. */
const MAX_MESSAGES = 80;

const INLINE_IMAGE = /^data:image\/(jpeg|png|webp|heic|heif);base64,/;

/** `error` está escrito para la persona: el chat lo enseña tal cual. */
const reject = (status: number, error: string) =>
  Response.json({ error }, { status });

export async function POST(req: Request) {
  const context = await createTRPCContext({ headers: req.headers });
  const viewer = await context.getViewer();

  if (!viewer) return reject(401, "Tu sesión terminó. Vuelve a entrar.");
  if (!viewer.access.canWrite) {
    return reject(402, "Tu espacio está en modo lectura. Activa el plan.");
  }

  const body = (await req.json().catch(() => null)) as {
    messages?: unknown;
  } | null;
  const parsed = await safeValidateUIMessages<ChatUIMessage>({
    messages: body?.messages,
  });
  if (!parsed.success) return reject(400, "No entendí ese mensaje.");
  if (parsed.data.length > MAX_MESSAGES) {
    return reject(400, "La conversación ya es muy larga. Empieza una nueva.");
  }

  // Una URL cualquiera haría que el servidor la descargara para el modelo: sólo
  // pasan fotos subidas por este espacio o incrustadas en el mensaje.
  const hasForeignFile = parsed.data.some((message) =>
    message.parts.some(
      (part) =>
        part.type === "file" &&
        !INLINE_IMAGE.test(part.url) &&
        !isWorkspaceReceipt(viewer.workspaceId, part.url),
    ),
  );
  if (hasForeignFile) return reject(400, "Sólo puedo leer fotos de tickets.");

  if (!(await takeTurn(context.db, viewer))) {
    return reject(
      429,
      `Llegaron al límite de ${AI_TURNS_PER_DAY} respuestas de hoy. Mañana seguimos.`,
    );
  }

  /**
   * El cliente ya cierra las confirmaciones que quedaron a medias, pero una
   * llamada a una tool sin resultado tumba el turno entero
   * (`AI_MissingToolResultsError`). Lo repetimos aquí para que ningún historial
   * viejo, el de un "Reintentar" por ejemplo, pueda tirar el endpoint.
   */
  const messages = dismissPendingApprovals(
    parsed.data.filter((message) => message.role !== "system"),
  );
  // Mismo contexto que la interfaz: las tools heredan sesión, espacio y permisos.
  const caller = createCaller(context);

  const result = streamText({
    model: MODEL,
    instructions: await buildInstructions({ caller, viewer, messages }),
    messages: await convertToModelMessages(messages),
    tools: createChatTools({ caller, timeZone: viewer.timeZone }),
    toolApproval: CHAT_TOOL_APPROVAL,
    stopWhen: isStepCount(8),
    abortSignal: req.signal,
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
