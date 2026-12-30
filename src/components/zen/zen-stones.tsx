"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

import { cn } from "~/lib/utils";
import { createZenEngine, type ZenEngine } from "./engine";

/**
 * Escena de la marca: una pila de piedras en equilibrio sobre arena
 * rastrillada, con los colores del tema. Es decorativa; sin WebGL queda el
 * fondo liso.
 */
export function ZenStones({
  count,
  className,
}: {
  /** Cuántas piedras hay en su sitio, de 0 a 5. */
  count: number;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<ZenEngine | null>(null);
  const countRef = useRef(count);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = createZenEngine(canvas, { animate: !reduceMotion });
    engineRef.current = engine;
    engine?.setCount(countRef.current);

    // La escena acompaña al puntero; con el dedo no hay a qué seguir.
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      engine?.setTilt(
        (event.clientX / window.innerWidth) * 2 - 1,
        (event.clientY / window.innerHeight) * 2 - 1,
      );
    };
    window.addEventListener("pointermove", onMove, { passive: true });

    return () => {
      window.removeEventListener("pointermove", onMove);
      engine?.destroy();
      engineRef.current = null;
    };
  }, [reduceMotion]);

  useEffect(() => {
    countRef.current = count;
    engineRef.current?.setCount(count);
  }, [count]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={cn("bg-background block size-full", className)}
    />
  );
}
