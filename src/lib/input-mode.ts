/**
 * Con qué se está manejando la app, en `<html data-input>`. Lo leen los estilos:
 * con el teclado nada se anima, porque quien lo usa repite la acción todo el
 * día; y cuando una capa le cede el lugar a otra, el velo no parpadea.
 */
type InputMode = "pointer" | "keyboard" | "relay";

export function setInputMode(mode: InputMode) {
  document.documentElement.dataset.input = mode;
}

export const isKeyboardDriven = () =>
  typeof document !== "undefined" &&
  document.documentElement.dataset.input === "keyboard";
