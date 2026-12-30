"use client";

import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { useTheme } from "next-themes";
import { Toaster as Sonner } from "sonner";

import { useIsMobile } from "~/hooks/use-mobile";

type ToasterProps = React.ComponentProps<typeof Sonner>;

/** Avisos sobre la superficie neutra del sistema: el color sólo va en el icono. */
const Toaster = (props: ToasterProps) => {
  const { resolvedTheme } = useTheme();
  const isMobile = useIsMobile();

  return (
    <Sonner
      theme={resolvedTheme as ToasterProps["theme"]}
      // En el teléfono las hojas y la barra viven abajo: el aviso va arriba para
      // no tapar el botón que se acaba de tocar.
      position={isMobile ? "top-center" : "bottom-right"}
      mobileOffset={{ top: "calc(env(safe-area-inset-top, 0px) + 0.5rem)" }}
      icons={{
        success: <CircleCheck className="text-success size-4" />,
        error: <CircleAlert className="text-destructive size-4" />,
        warning: <TriangleAlert className="text-muted-foreground size-4" />,
        info: <Info className="text-muted-foreground size-4" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius-lg)",
          fontFamily: "inherit",
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
