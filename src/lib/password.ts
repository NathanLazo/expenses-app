export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

/** Lo que queda de las contraseñas más usadas al quitarles números y signos. */
const COMMON = new Set([
  "abcdefghij",
  "administrador",
  "asdfghjkl",
  "bienvenido",
  "contrasena",
  "iloveyou",
  "password",
  "qazwsxedc",
  "qwert",
  "qwerty",
  "qwertyuiop",
  "teamo",
  "tequiero",
  "zenexpenses",
]);

/**
 * Por qué no sirve una contraseña, o `null` si sirve. No pide mayúsculas ni
 * símbolos: lo que la hace difícil es ser larga y no ser de las que se prueban
 * primero.
 */
export function passwordProblem(password: string, email = ""): string | null {
  if (password.length < PASSWORD_MIN) {
    return `Usa ${PASSWORD_MIN} caracteres o más`;
  }
  if (password.length > PASSWORD_MAX) {
    return `Usa ${PASSWORD_MAX} caracteres o menos`;
  }

  const plain = password.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const [user = ""] = email.toLowerCase().split("@");
  if (user.length > 3 && plain.includes(user)) {
    return "No uses tu correo en la contraseña";
  }

  const isGuessable =
    /^\d+$/.test(plain) ||
    new Set(plain).size < 5 ||
    COMMON.has(plain.replace(/[^a-z]/g, ""));
  return isGuessable
    ? "Es fácil de adivinar. Prueba con varias palabras"
    : null;
}
