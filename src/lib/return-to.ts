/**
 * Ruta a la que se vuelve después de iniciar sesión. Llega en la URL, así que
 * sólo se aceptan rutas internas: `//otro.sitio` y `/\otro.sitio` son dominios
 * ajenos para el navegador.
 */
export function safeReturnTo(value: unknown, fallback = "/") {
  if (typeof value !== "string" || !/^\/(?![/\\])/.test(value)) return fallback;
  if (value.startsWith("/login") || value.startsWith("/api/")) return fallback;
  return value;
}
