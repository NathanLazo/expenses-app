"use client";

import { ExpenseDialogProvider } from "~/components/expenses/expense-dialog-provider";
import { AppSidebar } from "~/components/layout/app-sidebar";
import { CommandMenuProvider } from "~/components/layout/command-menu";
import { InstallPrompt } from "~/components/layout/install-prompt";
import { MobileBar } from "~/components/layout/mobile-bar";
import { PageActionProvider } from "~/components/layout/page-actions";
import { PeriodProvider } from "~/components/providers/period-provider";
import { SidebarInset, SidebarProvider } from "~/components/ui/sidebar";

/**
 * Marco de la app: menú lateral en escritorio, barra inferior en el teléfono.
 * Cada página pone su encabezado con `<Page>`.
 */
export function AppShell({
  isSidebarOpen,
  children,
}: {
  isSidebarOpen: boolean;
  children: React.ReactNode;
}) {
  return (
    <PeriodProvider>
      <PageActionProvider>
        <ExpenseDialogProvider>
          <CommandMenuProvider>
            <SidebarProvider
              defaultOpen={isSidebarOpen}
              className="px-safe"
              style={{ "--sidebar-width": "15.5rem" } as React.CSSProperties}
            >
              {/* Primer elemento enfocable: salta el menú, que se repite en
                  todas las rutas. */}
              <a
                href="#contenido"
                className="bg-background focus:ring-ring text-ui fixed top-3 left-3 z-50 -translate-y-20 rounded-md border px-3 py-2 font-medium focus:translate-y-0 focus:ring-[3px] focus:outline-none"
              >
                Saltar al contenido
              </a>
              <AppSidebar />
              <SidebarInset className="min-w-0">
                <InsetFrame />
                {children}
                <MobileBar />
              </SidebarInset>
              <InstallPrompt />
            </SidebarProvider>
          </CommandMenuProvider>
        </ExpenseDialogProvider>
      </PageActionProvider>
    </PeriodProvider>
  );
}

/**
 * Marco redondeado del contenido. La página se desplaza con la ventana, así que
 * el navegador recuerda la posición al volver y el teclado funciona sin enfocar
 * nada; esta capa fija sólo dibuja el borde y tapa lo que asoma por fuera.
 */
function InsetFrame() {
  return (
    <div
      aria-hidden
      className="pointer-events-none sticky top-2 z-20 -mb-[calc(100svh-1rem)] hidden h-[calc(100svh-1rem)] shrink-0 rounded-xl border shadow-[0_0_0_1rem_var(--sidebar)] md:block"
    />
  );
}
