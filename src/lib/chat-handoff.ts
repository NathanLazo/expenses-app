/**
 * Mensaje escrito en otra pantalla para el asistente. Vive en memoria y no en la
 * URL: un enlace ajeno no debe poder hacer que reciba instrucciones.
 */
let pending: string | null = null;
let receiver: ((message: string) => void) | null = null;

export function leaveForChat(message: string) {
  if (receiver) receiver(message);
  else pending = message;
}

/** El chat recibe lo que ya le dejaron y lo que llegue mientras esté abierto. */
export function receiveForChat(onMessage: (message: string) => void) {
  receiver = onMessage;
  if (pending !== null) {
    const message = pending;
    pending = null;
    onMessage(message);
  }
  return () => {
    if (receiver === onMessage) receiver = null;
  };
}
