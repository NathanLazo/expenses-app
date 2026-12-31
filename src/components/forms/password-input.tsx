"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

import { Input } from "~/components/ui/input";
import { cn } from "~/lib/utils";

/** Contraseña con un botón para ver lo que se escribe. */
export function PasswordInput({
  className,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "type">) {
  const [isVisible, setIsVisible] = useState(false);
  const Icon = isVisible ? EyeOff : Eye;

  return (
    <div className="relative">
      <Input
        {...props}
        type={isVisible ? "text" : "password"}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        // Edge pone su propio botón para verla.
        className={cn("pr-11 [&::-ms-reveal]:hidden", className)}
      />
      <button
        type="button"
        aria-label="Mostrar contraseña"
        aria-pressed={isVisible}
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-md transition-colors duration-150 outline-none focus-visible:ring-[3px]"
        // Si el campo pierde el foco, en el teléfono se cierra el teclado.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setIsVisible((visible) => !visible)}
      >
        <Icon className="size-4" />
      </button>
    </div>
  );
}
