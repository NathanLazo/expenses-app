const ACCESS = /^\/(login|signup|reset|api)(?![\w-])/;

const INTERNAL = "http://interno.invalid";

/**
 * Ruta a la que se vuelve después de entrar. Llega en la URL, así que sólo se
 * aceptan rutas internas. La lee el mismo `URL` que usa el navegador, porque
 * `//otro.sitio`, `/\otro.sitio` y `/<tab>/otro.sitio` son dominios ajenos para
 * él. Tampoco sirven las de acceso, que mandarían de regreso.
 */
export function safeReturnTo(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/")) return "/";
  if (!URL.canParse(value, INTERNAL)) return "/";

  const { origin, pathname, search, hash } = new URL(value, INTERNAL);
  const isSafe =
    // `/.//otro.sitio` se queda en `//otro.sitio` al resolverse.
    origin === INTERNAL && !pathname.startsWith("//") && !ACCESS.test(pathname);
  return isSafe ? pathname + search + hash : "/";
}

/** Enlace a una pantalla de acceso que recuerda a dónde se iba. */
export const accessHref = (path: "/login" | "/signup", returnTo: string) =>
  returnTo === "/" ? path : `${path}?volver=${encodeURIComponent(returnTo)}`;
