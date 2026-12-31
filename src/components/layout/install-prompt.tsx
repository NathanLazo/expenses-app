"use client";

import { useEffect } from "react";
import { toast } from "sonner";

const DECIDED_KEY = "pwa-install-dismissed";

interface InstallEvent extends Event {
  prompt: () => Promise<unknown>;
}

/** Ofrece instalar la app cuando el navegador lo permite, hasta que la persona
 *  decida. */
export function InstallPrompt() {
  useEffect(() => {
    if (localStorage.getItem(DECIDED_KEY)) return;

    const remember = () => localStorage.setItem(DECIDED_KEY, "1");
    const offer = (event: Event) => {
      event.preventDefault();
      toast("Instala la app", {
        id: "instalar",
        description: "Ábrela desde tu pantalla de inicio.",
        duration: 15_000,
        action: {
          label: "Instalar",
          onClick: () => {
            remember();
            void (event as InstallEvent).prompt();
          },
        },
        cancel: { label: "Ahora no", onClick: remember },
        onDismiss: remember,
      });
    };

    window.addEventListener("beforeinstallprompt", offer);
    return () => window.removeEventListener("beforeinstallprompt", offer);
  }, []);

  return null;
}
