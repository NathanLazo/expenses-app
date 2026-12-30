import { Prisma } from "@prisma/client";

export const ERROR_CODES = [
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "VALIDATION_ERROR",
  "CONFLICT",
  "LIMIT_REACHED",
  "NOT_CONFIGURED",
  "INTERNAL_ERROR",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

const STATUS_BY_CODE: Record<ErrorCode, number> = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION_ERROR: 400,
  CONFLICT: 409,
  LIMIT_REACHED: 429,
  NOT_CONFIGURED: 501,
  INTERNAL_ERROR: 500,
};

export const ok = <T>(result: T, message: string) => ({
  result,
  error: null,
  status: 200,
  message,
});

export const fail = (error: ErrorCode, message: string) => ({
  result: null,
  error,
  status: STATUS_BY_CODE[error],
  message,
});

/**
 * Error esperado de una regla de negocio. Su `message` está en español y se le
 * puede enseñar a la persona; el de cualquier otro error se queda en el log.
 */
export class DomainError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "DomainError";
  }
}

export const notFound = (message: string) =>
  new DomainError("NOT_FOUND", message);

/**
 * Ejecuta un caso de uso y lo envuelve en el contrato `{ result, error, status,
 * message }` que lee toda la interfaz.
 *
 * Los errores de Prisma traen nombres de tabla y fragmentos de la consulta, así
 * que nunca salen tal cual: se traducen a un código y el detalle va al log.
 */
export async function respond<T>(
  messages: { ok: string; error: string },
  operation: () => Promise<T>,
) {
  try {
    return ok(await operation(), messages.ok);
  } catch (error: unknown) {
    if (error instanceof DomainError) return fail(error.code, error.message);

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      // Registro que ya no existe entre la lectura y la escritura.
      if (error.code === "P2025") return fail("NOT_FOUND", messages.error);
      // Choque con una restricción única o una llave foránea.
      if (error.code === "P2002" || error.code === "P2003") {
        return fail("CONFLICT", messages.error);
      }
    }

    console.error(error);
    return fail("INTERNAL_ERROR", messages.error);
  }
}
