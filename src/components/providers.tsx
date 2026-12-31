"use client";

import { ThemeProvider } from "~/lib/ThemeProvider";
import { Toaster } from "~/components/ui/sonner";
import { TooltipProvider } from "~/components/ui/tooltip";
import { TRPCReactProvider } from "~/trpc/react";
import { PWAInstallPrompt } from "~/components/pwa-install-prompt";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <TRPCReactProvider>
        {/* Antes que la app: así ya escucha cuando una página avisa algo en
            cuanto carga. */}
        <Toaster containerAriaLabel="Notificaciones" />
        <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
        <PWAInstallPrompt />
      </TRPCReactProvider>
    </ThemeProvider>
  );
}
