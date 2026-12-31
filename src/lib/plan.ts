/** Reglas del plan que también enseña la interfaz (precios, avisos, topes). */
export const TRIAL_DAYS = 14;

/** Miembros por espacio, contando invitaciones pendientes. El precio es por
 *  espacio, así que el tope sólo evita que sirva para enviar correo en masa. */
export const MAX_SEATS = 10;

/** Espacios que puede tener una misma cuenta. */
export const MAX_OWNED_WORKSPACES = 10;

/** Respuestas del asistente al día: por espacio con plan, y por cuenta dueña en
 *  la prueba. Confirmar una acción cuenta como otra, porque el modelo vuelve a
 *  correr. */
export const AI_TURNS_PER_DAY = 200;

export const INVITATION_DAYS = 7;

export type AccessReason =
  /** Espacio de quien opera la plataforma: gratis siempre. */
  | "EXEMPT"
  /** Stripe sin configurar: no hay forma de pagar, así que no se bloquea. */
  | "BILLING_OFF"
  | "SUBSCRIBED"
  | "TRIAL"
  | "EXPIRED";

export type WorkspaceAccess = {
  /** Sin acceso el espacio queda en sólo lectura: los datos nunca se esconden. */
  canWrite: boolean;
  reason: AccessReason;
  trialEndsAt: Date | null;
};
