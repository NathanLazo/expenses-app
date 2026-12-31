"use client";

import { useRef } from "react";

/** Cuánto seguiría avanzando un gesto que se suelta a esa velocidad (px/ms), con
 *  la misma desaceleración que el scroll de iOS. */
const project = (velocity: number) => (velocity * 0.998) / (1 - 0.998);

/** Más allá del tope el contenido resiste en vez de frenar en seco. */
const rubberBand = (overshoot: number, size: number) =>
  (overshoot * size * 0.55) / (size + 0.55 * overshoot);

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/**
 * Cierra una hoja inferior arrastrándola desde su encabezado. Sigue al dedo uno
 * a uno, se puede volver a tomar mientras regresa y, al soltar, decide por hacia
 * dónde iba el gesto y no por dónde se quedó.
 */
export function useSheetDrag(close: () => void) {
  const content = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    pointerId: number;
    height: number;
    grabbedAt: number;
    lastY: number;
    lastTime: number;
    velocity: number;
  } | null>(null);

  const moveTo = (offset: number, height: number) => {
    const sheet = content.current;
    if (!sheet) return;
    const y = offset < 0 ? -rubberBand(-offset, height) : offset;
    sheet.style.transform = `translate3d(0, ${y}px, 0)`;
    if (overlay.current) {
      overlay.current.style.opacity = String(1 - Math.max(y, 0) / height);
    }
  };

  const setStyle = (style: Partial<CSSStyleDeclaration>) => {
    for (const { current } of [content, overlay]) {
      if (current) Object.assign(current.style, style);
    }
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const sheet = content.current;
    if (
      !sheet ||
      !event.isPrimary ||
      event.button !== 0 ||
      !target.closest("[data-slot=sheet-header]") ||
      target.closest("button, a, input")
    ) {
      return;
    }

    // Desde donde esté en pantalla, aunque venga de regreso.
    const current = new DOMMatrixReadOnly(getComputedStyle(sheet).transform)
      .m42;
    const height = sheet.offsetHeight;
    sheet.setPointerCapture(event.pointerId);
    setStyle({ transition: "none" });
    moveTo(current, height);
    drag.current = {
      pointerId: event.pointerId,
      height,
      grabbedAt: event.clientY - current,
      lastY: event.clientY,
      lastTime: event.timeStamp,
      velocity: 0,
    };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const gesture = drag.current;
    if (gesture?.pointerId !== event.pointerId) return;

    const elapsed = event.timeStamp - gesture.lastTime;
    if (elapsed > 0) {
      const speed = (event.clientY - gesture.lastY) / elapsed;
      gesture.velocity = gesture.velocity * 0.3 + speed * 0.7;
    }
    gesture.lastY = event.clientY;
    gesture.lastTime = event.timeStamp;
    moveTo(event.clientY - gesture.grabbedAt, gesture.height);
  };

  const onPointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    const gesture = drag.current;
    const sheet = content.current;
    if (gesture?.pointerId !== event.pointerId || !sheet) return;
    drag.current = null;

    // Quien se detiene antes de soltar ya no está lanzando la hoja.
    const isResting = event.timeStamp - gesture.lastTime > 80;
    const velocity = isResting ? 0 : gesture.velocity;
    const offset = event.clientY - gesture.grabbedAt;
    const { height } = gesture;

    const isClosing =
      event.type === "pointerup" && offset + project(velocity) > height / 2;

    // Sin estilos propios vuelve a mandar el estado de la hoja, y la transición
    // sale de donde la dejó el dedo.
    setStyle({ transition: "", opacity: "" });
    // Con menos movimiento no se desliza: se desvanece ahí mismo.
    const isStill = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (!isClosing || !isStill) sheet.style.transform = "";

    if (isClosing) {
      // Con un gesto rápido la salida dura lo que tardaría a esa velocidad.
      const remaining = Math.max(height - offset, 0);
      const duration = clamp(remaining / Math.max(velocity, 0.1), 120, 250);
      for (const { current } of [content, overlay]) {
        current?.style.setProperty("--float-out", `${duration}ms`);
      }
      close();
    }
  };

  return {
    content,
    overlay,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
    },
  };
}
