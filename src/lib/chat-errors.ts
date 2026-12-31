/** Motivos por los que un turno se rechaza antes de ejecutar nada. */
export const CHAT_ERROR_CODES = [
  "UNAUTHORIZED",
  "CONFLICT",
  "PAYMENT_REQUIRED",
  "VALIDATION_ERROR",
  "CONVERSATION_FULL",
  "LIMIT_REACHED",
  "INTERNAL_ERROR",
  "OFFLINE",
] as const;

export type ChatErrorCode = (typeof CHAT_ERROR_CODES)[number];

export type ChatRejection = { error: ChatErrorCode; message: string };

const isRejection = (value: unknown): value is ChatRejection =>
  typeof value === "object" &&
  value !== null &&
  "message" in value &&
  typeof value.message === "string" &&
  "error" in value &&
  CHAT_ERROR_CODES.some((code) => code === value.error);

/**
 * El SDK entrega la respuesta de la ruta como texto del error. Si no es un
 * rechazo, la falla ocurrió con el turno ya en marcha y no se sabe hasta dónde
 * llegó.
 */
export function rejectionOf(error: Error | undefined): ChatRejection | null {
  if (!error) return null;
  try {
    const body: unknown = JSON.parse(error.message);
    return isRejection(body) ? body : null;
  } catch {
    return null;
  }
}
