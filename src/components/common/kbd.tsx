"use client";

import { useSyncExternalStore } from "react";

import { cn } from "~/lib/utils";

const never = () => () => undefined;
const isApple = () => /mac|iphone|ipad/i.test(navigator.userAgent);

/** Símbolo de la tecla de comando del equipo: ⌘ en Apple, Ctrl en el resto. */
export function useModKey() {
  return useSyncExternalStore(never, isApple, () => true) ? "⌘" : "Ctrl";
}

export function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "text-muted-foreground bg-background inline-flex h-5 min-w-5 items-center justify-center rounded-sm border px-1 font-sans text-[0.6875rem] leading-none font-medium",
        className,
      )}
      {...props}
    />
  );
}
