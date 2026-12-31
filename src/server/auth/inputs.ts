import { z } from "zod";

import { PASSWORD_MAX } from "~/lib/password";

const INVALID_EMAIL = "Escribe un correo válido";

/** El correo identifica a la cuenta: siempre en minúsculas y sin espacios. */
export const emailInput = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, INVALID_EMAIL)
  .email(INVALID_EMAIL);

/** El nombre de la persona, que ven los demás miembros. */
export const nameInput = z
  .string()
  .trim()
  .min(1, "Escribe tu nombre")
  .max(60, "Usa 60 caracteres o menos");

/** Sólo el tamaño: si es buena o es la correcta lo decide el servicio. */
export const passwordInput = z
  .string()
  .min(1, "Escribe tu contraseña")
  .max(PASSWORD_MAX, `Usa ${PASSWORD_MAX} caracteres o menos`);
