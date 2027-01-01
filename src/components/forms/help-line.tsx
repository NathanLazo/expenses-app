import { cn } from "~/lib/utils";

/** La ayuda de un campo y, en su mismo lugar, lo que haya que decir de lo
 *  escrito. Van uno sobre otro: el mensaje aparece sin mover lo de abajo. */
export function HelpLine({
  help,
  children,
  ...props
}: React.ComponentProps<"p"> & { help: React.ReactNode }) {
  return (
    <p
      className="text-ui grid grid-cols-1 text-pretty wrap-anywhere *:col-start-1 *:row-start-1"
      {...props}
    >
      <span
        className={cn("text-muted-foreground", children ? "invisible" : null)}
      >
        {help}
      </span>
      {children}
    </p>
  );
}
