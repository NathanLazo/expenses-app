import type { InferUITools, UIDataTypes, UIMessage } from "ai";

import type { createChatTools } from "~/server/ai/tools";

/**
 * Tipos de las tools inferidos del servidor. El import es `import type`, así que
 * desaparece al compilar y el bundle del cliente nunca toca Prisma ni tRPC.
 */
export type ChatTools = InferUITools<ReturnType<typeof createChatTools>>;

export type ChatUIMessage = UIMessage<never, UIDataTypes, ChatTools>;

export type ChatMessagePart = ChatUIMessage["parts"][number];
