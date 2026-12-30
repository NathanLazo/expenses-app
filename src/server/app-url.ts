import "server-only";

import { env } from "~/env";

/**
 * Origen público de la app, para enlaces en correos y regresos de Stripe y
 * Google. Sale siempre de la configuración: tomarlo del encabezado `Host`
 * permitiría que alguien pida una invitación con un dominio suyo y el correo
 * saliera firmado por nosotros apuntando a ese dominio.
 */
export function getAppUrl() {
  const configured =
    env.AUTH_URL ??
    (process.env.VERCEL_ENV === "production" &&
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : `http://localhost:${process.env.PORT ?? 3000}`);

  return new URL(configured).origin;
}

export function appUrl(path: `/${string}`) {
  return `${getAppUrl()}${path}`;
}
