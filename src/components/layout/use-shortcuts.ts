"use client";

import { useEffect, useRef } from "react";

import { useExpenseDialog } from "~/components/expenses/expense-dialog-provider";
import { usePageAction } from "~/components/layout/page-actions";
import { setInputMode } from "~/lib/input-mode";

/** Marca el buscador de la página para que `/` lo enfoque. */
export const PAGE_SEARCH_PROPS = { "data-page-search": "" } as const;

/** El campo de algo que ya se está cerrando no cuenta. */
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.matches("input, textarea, select")) &&
  !target.closest("[role=dialog][data-state=closed]");

const hasLayerOpen = () =>
  document.querySelector(
    ":is([role=dialog], [role=alertdialog], [role=menu], [role=listbox])[data-state=open]",
  ) !== null;

/** Atajos globales. Con una sola letra sólo funcionan si no se está escribiendo
 *  ni hay algo abierto encima. */
export function useShortcuts(handlers: {
  toggleMenu: () => void;
  openShortcuts: () => void;
}) {
  const action = usePageAction();
  const { openCreate } = useExpenseDialog();
  const latest = useRef({ ...handlers, create: openCreate });

  useEffect(() => {
    latest.current = { ...handlers, create: action?.onSelect ?? openCreate };
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const { toggleMenu, openShortcuts, create } = latest.current;

      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        toggleMenu();
        return;
      }

      const hasModifier = event.metaKey || event.ctrlKey || event.altKey;
      if (hasModifier || event.repeat) return;
      if (isTyping(event.target) || hasLayerOpen()) return;

      if (event.key === "?") {
        event.preventDefault();
        openShortcuts();
      } else if (event.key.toLowerCase() === "n") {
        event.preventDefault();
        create();
      } else if (event.key === "/") {
        event.preventDefault();
        const field =
          document.querySelector<HTMLInputElement>("[data-page-search]");
        if (field) field.focus();
        else toggleMenu();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    // En un teléfono las teclas son para escribir, no para manejar la app.
    const hasMouse = window.matchMedia("(pointer: fine)");
    // Antes que nadie: lo que abra esta misma tecla ya nace sin animación.
    const onKey = () => setInputMode(hasMouse.matches ? "keyboard" : "pointer");
    const onPointer = () => setInputMode("pointer");
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointer, true);
    };
  }, []);
}
