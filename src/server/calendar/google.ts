import "server-only";

import { z } from "zod";

import { env } from "~/env";
import { appUrl } from "~/server/app-url";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const API_URL = "https://www.googleapis.com/calendar/v3";

/**
 * El permiso más angosto que alcanza: sólo deja crear calendarios nuevos y
 * tocar los eventos de esos. La app no puede ver la agenda de la persona.
 */
const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.app.created";
const SCOPES = ["openid", "email", CALENDAR_SCOPE];

const TIMEOUT_MS = 10_000;

export const isCalendarConfigured = Boolean(
  env.AUTH_GOOGLE_ID && env.AUTH_GOOGLE_SECRET && env.AUTH_SECRET,
);

/** La persona retiró el permiso o el token venció: toca volver a conectar. */
export class CalendarAccessRevokedError extends Error {
  constructor() {
    super("Google rechazó el acceso al calendario");
    this.name = "CalendarAccessRevokedError";
  }
}

export class GoogleApiError extends Error {
  constructor(
    readonly status: number,
    action: string,
  ) {
    super(`Google respondió ${status} al ${action}`);
    this.name = "GoogleApiError";
  }
}

const redirectUri = () => appUrl("/api/calendar/callback");

export function buildConsentUrl(input: {
  state: string;
  codeChallenge: string;
  loginHint: string;
}) {
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: env.AUTH_GOOGLE_ID ?? "",
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: SCOPES.join(" "),
    state: input.state,
    code_challenge: input.codeChallenge,
    code_challenge_method: "S256",
    login_hint: input.loginHint,
    // Sin estos dos, Google sólo entrega el token de actualización la primera
    // vez, y volver a conectar dejaría la cuenta sin acceso continuo.
    access_type: "offline",
    prompt: "consent",
  }).toString();
  return url.toString();
}

async function requestToken(params: Record<string, string>) {
  return fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.AUTH_GOOGLE_ID ?? "",
      client_secret: env.AUTH_GOOGLE_SECRET ?? "",
      ...params,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

const grantSchema = z.object({
  refresh_token: z.string(),
  id_token: z.string(),
  scope: z.string(),
});

const idTokenSchema = z.object({ email: z.string().email() });

export async function exchangeCode(code: string, codeVerifier: string) {
  const response = await requestToken({
    grant_type: "authorization_code",
    redirect_uri: redirectUri(),
    code,
    code_verifier: codeVerifier,
  });
  if (!response.ok) {
    throw new GoogleApiError(response.status, "canjear el código");
  }

  const grant = grantSchema.parse(await response.json());

  // La pantalla de consentimiento deja desmarcar permisos: se puede volver con
  // un token válido que no alcanza para crear el calendario.
  if (!grant.scope.split(" ").includes(CALENDAR_SCOPE)) {
    await revokeToken(grant.refresh_token);
    throw new CalendarAccessRevokedError();
  }

  // El `id_token` llegó directo de Google por TLS en esta misma respuesta, así
  // que basta con leerlo; verificar la firma no agregaría nada.
  const payload = grant.id_token.split(".")[1] ?? "";
  const { email } = idTokenSchema.parse(
    JSON.parse(Buffer.from(payload, "base64url").toString("utf8")),
  );

  return { refreshToken: grant.refresh_token, email };
}

export async function getAccessToken(refreshToken: string) {
  const response = await requestToken({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });

  if (!response.ok) {
    const body = z
      .object({ error: z.string() })
      .safeParse(await response.json().catch(() => null));
    if (body.success && body.data.error === "invalid_grant") {
      throw new CalendarAccessRevokedError();
    }
    throw new GoogleApiError(response.status, "renovar el acceso");
  }

  return z.object({ access_token: z.string() }).parse(await response.json())
    .access_token;
}

/** Mejor esfuerzo: si falla, el permiso sigue visible en la cuenta de Google y
 *  se puede quitar desde ahí. */
export async function revokeToken(refreshToken: string) {
  try {
    await fetch(REVOKE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: refreshToken }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    console.error("[calendar] no se pudo revocar el acceso", error);
  }
}

/** Cliente mínimo del API de Calendar, ya autenticado. */
export function calendarClient(accessToken: string) {
  const request = (path: string, method: string, body?: unknown) =>
    fetch(`${API_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

  const eventsPath = (calendarId: string) =>
    `/calendars/${encodeURIComponent(calendarId)}/events`;

  return {
    async createCalendar(input: { summary: string; timeZone: string }) {
      const response = await request("/calendars", "POST", input);
      if (!response.ok) {
        throw new GoogleApiError(response.status, "crear el calendario");
      }
      return z.object({ id: z.string() }).parse(await response.json()).id;
    },

    /** `false` si el calendario ya no existe: la persona pudo borrarlo. */
    async putEvent(calendarId: string, eventId: string, event: object) {
      const updated = await request(
        `${eventsPath(calendarId)}/${eventId}`,
        "PUT",
        event,
      );
      if (updated.ok) return true;
      if (updated.status !== 404) {
        throw new GoogleApiError(updated.status, "actualizar el evento");
      }

      const created = await request(eventsPath(calendarId), "POST", {
        id: eventId,
        ...event,
      });
      if (created.ok) return true;
      if (created.status === 404) return false;
      throw new GoogleApiError(created.status, "crear el evento");
    },

    async deleteEvent(calendarId: string, eventId: string) {
      const response = await request(
        `${eventsPath(calendarId)}/${eventId}`,
        "DELETE",
      );
      // 404 y 410: ya no estaba, que es lo que se quería.
      if (!response.ok && response.status !== 404 && response.status !== 410) {
        throw new GoogleApiError(response.status, "borrar el evento");
      }
    },

    async deleteCalendar(calendarId: string) {
      const response = await request(
        `/calendars/${encodeURIComponent(calendarId)}`,
        "DELETE",
      );
      if (!response.ok && response.status !== 404) {
        throw new GoogleApiError(response.status, "borrar el calendario");
      }
    },
  };
}

export type CalendarClient = ReturnType<typeof calendarClient>;
