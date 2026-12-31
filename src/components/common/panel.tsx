import { useId } from "react";

import { cn } from "~/lib/utils";

type PanelProps = Omit<React.ComponentProps<"section">, "title"> & {
  title: string;
  /** Un `<InfoHint>` junto al título. */
  hint?: React.ReactNode;
  actions?: React.ReactNode;
  /** Resumen al pie, separado por una línea. */
  footer?: React.ReactNode;
};

/** Superficie con título. Dentro no van más tarjetas: se separa con líneas. */
export function Panel({
  title,
  hint,
  actions,
  footer,
  className,
  children,
  ...props
}: PanelProps) {
  const id = useId();

  return (
    <section
      aria-labelledby={id}
      className={cn("surface flex min-w-0 flex-col", className)}
      {...props}
    >
      {/* Si el título y los controles no caben juntos, ellos bajan: el título
          nunca se corta. */}
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 px-4 py-1">
        <div className="flex min-h-10 min-w-0 grow items-center gap-1">
          <h2 id={id} className="text-title truncate font-medium">
            {title}
          </h2>
          {hint}
        </div>
        {actions ? (
          <div className="flex shrink-0 items-center gap-2">{actions}</div>
        ) : null}
      </header>
      {children}
      {footer ? (
        <footer className="text-muted-foreground text-ui mt-auto flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1 border-t px-4 py-2">
          {footer}
        </footer>
      ) : null}
    </section>
  );
}
