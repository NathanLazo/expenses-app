"use client";

import { Info } from "lucide-react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "~/components/ui/popover";

/** Un nombre y su ayuda. El icono va pegado a la última palabra, para que no se
 *  quede solo si el nombre ocupa dos renglones. */
export function HintedLabel({
  children,
  hint,
}: {
  children: string;
  hint?: React.ReactNode;
}) {
  if (!hint) return children;
  const words = children.split(" ");
  const last = words.pop();
  return (
    <>
      {words.map((word) => `${word} `).join("")}
      <span className="inline-flex items-center gap-0.5 align-bottom whitespace-nowrap">
        {last}
        {hint}
      </span>
    </>
  );
}

type InfoHintProps = {
  /** De qué cifra habla, para quien usa lector de pantalla. */
  label: string;
  children: React.ReactNode;
  /** De dónde sale el dato. */
  source?: string;
};

/** Explica una cifra. Es un popover y no un tooltip para que también se pueda
 *  leer con el dedo. */
export function InfoHint({ label, children, source }: InfoHintProps) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Qué es ${label}`}
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 data-[state=open]:text-foreground relative inline-flex size-5 shrink-0 items-center justify-center rounded-sm transition-colors outline-none after:absolute after:-inset-2 focus-visible:ring-[3px]"
      >
        <Info className="size-3.5" />
      </PopoverTrigger>
      <PopoverContent align="start" className="text-ui w-64 space-y-2 p-3">
        <p className="text-pretty">{children}</p>
        {source ? (
          <p className="text-muted-foreground text-pretty">{source}</p>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
