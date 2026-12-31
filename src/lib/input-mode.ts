/**
 * Con qué se está manejando la app, en `<html data-input>`. Lo leen los estilos:
 * con el teclado nada se anima, porque quien lo usa repite la acción todo el
 * día; y cuando una capa le cede el lugar a otra, el velo no parpadea.
 */
type InputMode =
  | "pointer"
  | "keyboard"
  /** Una tecla en una pantalla táctil: ahí se escribe, no se maneja la app. */
  | "typing"
  /** Una capa le cede el lugar a otra. */
  | "relay";

export function setInputMode(mode: InputMode) {
  document.documentElement.dataset.input = mode;
}

export const modeIs = (mode: InputMode) =>
  typeof document !== "undefined" &&
  document.documentElement.dataset.input === mode;

export const isKeyboardDriven = () => modeIs("keyboard");

/** Lo último fue una tecla, con o sin ratón: lo que cambia sigue a lo escrito y
 *  no se anima. */
export const isFollowingKeys = () => modeIs("keyboard") || modeIs("typing");
