import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/*
 * Los tamaños propios de `globals.css` se declaran aquí: sin esto,
 * tailwind-merge los toma por colores y `text-ui text-muted-foreground` pierde
 * el tamaño.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["display", "heading", "ui", "title", "figure", "hero"],
      ease: ["brand", "drawer"],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
