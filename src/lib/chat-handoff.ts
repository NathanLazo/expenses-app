/**
 * Mensaje escrito en otra pantalla que el chat debe enviar al abrirse. Vive en
 * memoria y no en la URL: un enlace ajeno no debe poder hacer que el asistente
 * reciba instrucciones.
 */
let pending: string | null = null;

export const leaveForChat = (message: string) => {
  pending = message;
};

export function takeForChat() {
  const message = pending;
  pending = null;
  return message;
}
