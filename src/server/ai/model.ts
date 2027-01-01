import "server-only";

import type { LanguageModel } from "ai";

/**
 * Se resuelve por el AI Gateway de Vercel (`provider/modelo`), así que no hace
 * falta instalar el paquete del proveedor ni manejar su API key: en Vercel basta
 * con el OIDC del proyecto y en local con `AI_GATEWAY_API_KEY`.
 */
export const CHAT_MODEL: LanguageModel = "anthropic/claude-haiku-5.5";
