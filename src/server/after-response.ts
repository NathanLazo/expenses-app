import "server-only";

import { after } from "next/server";

/**
 * Trabajo que no debe hacer esperar a nadie, como avisarle a Google: corre
 * cuando la respuesta ya salió. `after` mantiene viva la función en Vercel hasta
 * que termine; una promesa suelta se congelaría con ella.
 */
export function afterResponse(label: string, task: () => Promise<unknown>) {
  after(async () => {
    try {
      await task();
    } catch (error) {
      console.error(`[${label}]`, error);
    }
  });
}
