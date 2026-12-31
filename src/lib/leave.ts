let isLeaving = false;

// "Atrás" puede revivir la página tal como quedó, con datos de otra cuenta o un
// botón que se quedó esperando.
if (typeof window !== "undefined") {
  window.addEventListener("pageshow", ({ persisted }) => {
    if (persisted && isLeaving) window.location.reload();
  });
}

/**
 * Sale con una carga completa: cambiar de cuenta o de espacio cambia todos los
 * datos, y así no queda nada del anterior en memoria. La primera salida gana;
 * lo que falle mientras se va ya no decide a dónde.
 */
export function leaveTo(href: string) {
  if (isLeaving) return;
  isLeaving = true;
  window.location.assign(href);
}
