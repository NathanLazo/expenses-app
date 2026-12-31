const ACCESS = /^\/(login|signup|reset|api)(?![\w-])/;

/**
 * Ruta a la que se vuelve después de entrar. Llega en la URL, así que sólo se
 * aceptan rutas internas: `//otro.sitio` y `/\otro.sitio` son dominios ajenos
 * para el navegador. Tampoco las de acceso, que mandarían de regreso.
 */
export function safeReturnTo(value: unknown) {
  const isInternal = typeof value === "string" && /^\/(?![/\\])/.test(value);
  return isInternal && !ACCESS.test(value) ? value : "/";
}

/** Enlace a una pantalla de acceso que recuerda a dónde se iba. */
export const accessHref = (path: "/login" | "/signup", returnTo: string) =>
  returnTo === "/" ? path : `${path}?volver=${encodeURIComponent(returnTo)}`;
