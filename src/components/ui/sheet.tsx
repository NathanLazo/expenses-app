"use client"

import * as React from "react"
import * as SheetPrimitive from "@radix-ui/react-dialog"
import { XIcon } from "lucide-react"

import { useReturnFocus } from "~/hooks/use-return-focus"
import { useSheetDrag } from "~/hooks/use-sheet-drag"
import { cn } from "~/lib/utils"

function Sheet({ ...props }: React.ComponentProps<typeof SheetPrimitive.Root>) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />
}

function SheetTrigger({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

function SheetClose({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Close>) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />
}

function SheetPortal({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Portal>) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />
}

function SheetOverlay({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Overlay>) {
  return (
    <SheetPrimitive.Overlay
      data-slot="sheet-overlay"
      className={cn(
        "float fixed inset-0 z-50 bg-black/50 [--float-away:none] [--float-ease:var(--ease-drawer)] [--float-in:400ms] [--float-out:250ms]",
        className
      )}
      {...props}
    />
  )
}

function SheetContent({
  className,
  children,
  side = "right",
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & {
  side?: "top" | "right" | "bottom" | "left"
}) {
  const closeButton = React.useRef<HTMLButtonElement>(null)
  const { content, overlay, handlers } = useSheetDrag(() =>
    closeButton.current?.click()
  )
  const returnFocus = useReturnFocus()

  return (
    <SheetPortal>
      <SheetOverlay ref={overlay} />
      <SheetPrimitive.Content
        ref={content}
        data-slot="sheet-content"
        className={cn(
          "float bg-background fixed z-50 flex flex-col gap-4 shadow-lg outline-none [--float-fade:1] [--float-ease:var(--ease-drawer)] [--float-in:400ms] [--float-out:250ms]",
          side === "right" &&
            "[--float-away:translateX(100%)] inset-y-0 right-0 h-full w-3/4 border-l sm:max-w-sm",
          side === "left" &&
            "[--float-away:translateX(-100%)] inset-y-0 left-0 h-full w-3/4 border-r sm:max-w-sm",
          side === "top" &&
            "[--float-away:translateY(-100%)] inset-x-0 top-0 h-auto border-b",
          side === "bottom" &&
            "[--float-away:translateY(100%)] px-safe inset-x-0 bottom-0 h-auto rounded-t-xl border-t *:data-[slot=sheet-header]:touch-none *:data-[slot=sheet-header]:pt-6 *:data-[slot=sheet-header]:select-none",
          className
        )}
        {...(side === "bottom" ? handlers : null)}
        {...returnFocus}
        {...props}
      >
        {side === "bottom" ? (
          <span
            aria-hidden
            className="bg-muted-foreground/30 pointer-events-none absolute top-2 left-1/2 h-1 w-9 -translate-x-1/2 rounded-full"
          />
        ) : null}
        {children}
        <SheetPrimitive.Close
          ref={closeButton}
          className={cn(
            "text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 absolute top-4.75 right-4 rounded-sm transition-colors duration-150 outline-none after:absolute after:-inset-3 focus-visible:ring-[3px] disabled:pointer-events-none",
            side === "bottom" && "top-6.75"
          )}
        >
          <XIcon className="size-4" />
          <span className="sr-only">Cerrar</span>
        </SheetPrimitive.Close>
      </SheetPrimitive.Content>
    </SheetPortal>
  )
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-1.5 p-4", className)}
      {...props}
    />
  )
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex flex-col gap-2 p-4", className)}
      {...props}
    />
  )
}

function SheetTitle({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn("text-foreground font-semibold", className)}
      {...props}
    />
  )
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  )
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
}
