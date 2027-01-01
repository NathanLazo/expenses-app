import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  /**
   * Specify your server-side environment variables schema here. This way you can ensure the app
   * isn't built with invalid env vars.
   */
  server: {
    DATABASE_URL: z.string().url(),
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    /**
     * Token del store de Vercel Blob donde se guardan las fotos de los tickets.
     * Vercel lo inyecta al vincular el store; en local se obtiene con
     * `vercel env pull .env`.
     *
     * Es opcional a propósito: adjuntar el ticket es opcional, así que sin
     * store la app sigue funcionando y sólo falla la subida (con un mensaje
     * claro) en vez de impedir que arranque.
     */
    BLOB_READ_WRITE_TOKEN: z.string().min(1).optional(),
    /**
     * Key del AI Gateway de Vercel, que es por donde el chat habla con el
     * modelo. En un deploy de Vercel no hace falta (el proyecto se autentica
     * con OIDC); en local se obtiene con `vercel env pull .env` o creando una
     * key en el dashboard.
     *
     * Opcional a propósito, igual que el token de Blob: sin ella la app
     * arranca y sólo falla la ruta del chat.
     */
    AI_GATEWAY_API_KEY: z.string().min(1).optional(),

    /**
     * Firma las cookies de sesión y deriva la llave que cifra los tokens de
     * Google Calendar. Se genera con `npx auth secret`. Cambiarlo cierra todas
     * las sesiones y obliga a volver a conectar los calendarios.
     */
    AUTH_SECRET:
      process.env.NODE_ENV === "production"
        ? z.string().min(32)
        : z.string().min(1).optional(),
    /** Origen público, por ejemplo https://app.midominio.com. En Vercel se deduce. */
    AUTH_URL: z.string().url().optional(),
    /** Cliente OAuth de Google: conecta Google Calendar. */
    AUTH_GOOGLE_ID: z.string().min(1).optional(),
    AUTH_GOOGLE_SECRET: z.string().min(1).optional(),
    /** Invitaciones y recuperación de contraseña por correo. */
    RESEND_API_KEY: z.string().min(1).optional(),
    /** Remitente verificado en Resend, por ejemplo "Zen <hola@midominio.com>". */
    EMAIL_FROM: z.string().min(3).optional(),
    /**
     * Correos separados por coma cuyos espacios nunca pagan. Es la cuenta de
     * quien opera la plataforma, y también quien adopta los datos anteriores a
     * los espacios de trabajo.
     */
    PLATFORM_OWNER_EMAILS: z.string().optional(),
    /**
     * Contraseña con la que esos correos entran la primera vez. No se pueden
     * registrar en la pantalla: cualquiera que supiera uno se quedaría con la
     * cuenta. Una vez usada, la app ya no la lee.
     */
    PLATFORM_OWNER_INITIAL_PASSWORD: z.string().min(10).max(128).optional(),

    /**
     * Cobro del SaaS. Sin las cuatro variables el cobro queda apagado y ningún
     * espacio se bloquea: bloquear sin forma de pagar no tendría salida.
     */
    STRIPE_SECRET_KEY: z.string().startsWith("sk_").optional(),
    STRIPE_WEBHOOK_SECRET: z.string().startsWith("whsec_").optional(),
    STRIPE_PRICE_MONTHLY: z.string().startsWith("price_").optional(),
    STRIPE_PRICE_YEARLY: z.string().startsWith("price_").optional(),
  },

  /**
   * Specify your client-side environment variables schema here. This way you can ensure the app
   * isn't built with invalid env vars. To expose them to the client, prefix them with
   * `NEXT_PUBLIC_`.
   */
  client: {
    // NEXT_PUBLIC_CLIENTVAR: z.string(),
  },

  /**
   * You can't destruct `process.env` as a regular object in the Next.js edge runtimes (e.g.
   * middlewares) or client-side so we need to destruct manually.
   */
  runtimeEnv: {
    DATABASE_URL: process.env.DATABASE_URL,
    NODE_ENV: process.env.NODE_ENV,
    BLOB_READ_WRITE_TOKEN: process.env.BLOB_READ_WRITE_TOKEN,
    AI_GATEWAY_API_KEY: process.env.AI_GATEWAY_API_KEY,
    AUTH_SECRET: process.env.AUTH_SECRET,
    AUTH_URL: process.env.AUTH_URL,
    AUTH_GOOGLE_ID: process.env.AUTH_GOOGLE_ID,
    AUTH_GOOGLE_SECRET: process.env.AUTH_GOOGLE_SECRET,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    PLATFORM_OWNER_EMAILS: process.env.PLATFORM_OWNER_EMAILS,
    PLATFORM_OWNER_INITIAL_PASSWORD:
      process.env.PLATFORM_OWNER_INITIAL_PASSWORD,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
    STRIPE_PRICE_MONTHLY: process.env.STRIPE_PRICE_MONTHLY,
    STRIPE_PRICE_YEARLY: process.env.STRIPE_PRICE_YEARLY,
    // NEXT_PUBLIC_CLIENTVAR: process.env.NEXT_PUBLIC_CLIENTVAR,
  },
  /**
   * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation. This is especially
   * useful for Docker builds.
   */
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  /**
   * Makes it so that empty strings are treated as undefined. `SOME_VAR: z.string()` and
   * `SOME_VAR=''` will throw an error.
   */
  emptyStringAsUndefined: true,
});
