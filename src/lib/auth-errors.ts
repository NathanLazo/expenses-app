const MESSAGES: Record<string, string> = {
  Limite:
    "Ya te mandamos varios enlaces. Usa el más reciente o espera unos minutos.",
  Verification:
    "Ese enlace ya se usó o venció. Pide uno nuevo y ábrelo en este dispositivo.",
  AccessDenied:
    "No se pudo entrar con esa cuenta. Revisa que su correo esté verificado.",
  OAuthAccountNotLinked:
    "Ese correo ya entra de otra forma. Usa el método con el que te registraste.",
  Configuration:
    "El acceso no está bien configurado. Revisa las variables de entorno.",
};

export function signInErrorMessage(code: string) {
  return MESSAGES[code] ?? "No se pudo iniciar sesión. Inténtalo de nuevo.";
}
