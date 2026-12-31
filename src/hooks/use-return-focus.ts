import { useRef } from "react";

import { modeIs, setInputMode } from "~/lib/input-mode";

const LAYER = "[role=dialog], [role=alertdialog], [role=menu], [role=listbox]";
/** Capas de paso: al irse le devuelven el foco a su propio botón. */
const PASSING =
  "[role=menu], [role=listbox], [role=dialog][data-state=closed], [role=alertdialog][data-state=closed]";

/** Lo que va después en el documento se abrió encima de la capa. */
const isBelow = (element: Element | null, layer: Element): element is Element =>
  element !== null &&
  Boolean(
    element.compareDocumentPosition(layer) & Node.DOCUMENT_POSITION_FOLLOWING,
  );

/**
 * Radix sólo devuelve el foco a su `Trigger`, y aquí casi todo se abre por
 * estado: al cerrar, quien usa el teclado perdía su lugar en la página. Vuelve
 * al elemento desde el que entró y, si ya no existe, al contenido.
 */
export function useReturnFocus() {
  const opener = useRef<Element | null>(null);

  const remember = (element: Element) => {
    if (!element.closest(PASSING)) opener.current ??= element;
  };

  return {
    onFocus: ({
      currentTarget: layer,
      relatedTarget: from,
    }: React.FocusEvent<HTMLElement>) => {
      if (isBelow(from, layer)) remember(from);
    },
    // El menú que abrió esta capa termina de irse y manda el foco a su botón, o
    // el router lo pone en la página nueva. Radix no lo detiene si el campo se
    // enfocó solo.
    onBlur: ({
      currentTarget: layer,
      relatedTarget: to,
      target,
    }: React.FocusEvent<HTMLElement>) => {
      if (layer.dataset.state !== "open" || !isBelow(to, layer)) return;
      remember(to);
      target.focus({ preventScroll: true });
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      const from = opener.current;
      opener.current = null;

      const active = document.activeElement;
      const isTaken =
        active !== null && active !== document.body && !active.closest(LAYER);
      if (isTaken) return;

      // En un teléfono se guarda con el Enter del teclado en pantalla: el anillo
      // se quedaría en el botón hasta el siguiente toque.
      if (modeIs("typing")) setInputMode("pointer");

      const target = from?.isConnected
        ? from
        : document.getElementById("contenido");
      if (target instanceof HTMLElement) target.focus({ preventScroll: true });
    },
  };
}
