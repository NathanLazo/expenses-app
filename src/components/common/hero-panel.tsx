import { RollingMoney } from "~/components/common/money";
import { Skeleton } from "~/components/ui/skeleton";
import { useAppSettings } from "~/hooks/use-app-settings";
import { cn } from "~/lib/utils";

/** Ancho medio de un carácter de la cifra grande, en em. */
const FIGURE_CHAR = 0.54;

type HeroPanelProps = {
  /** Nombre de la región, para lectores de pantalla. */
  label: string;
  title: string;
  /** Un `<InfoHint>` junto al título. */
  hint?: React.ReactNode;
  /** Control a la derecha del título. */
  control?: React.ReactNode;
  /** `null` mientras carga. */
  value: number | null;
  /** Las demás cifras que puede tomar al recorrer la gráfica. */
  peers?: number[];
  note?: React.ReactNode;
  /** Gráfica y leyenda. */
  children: React.ReactNode;
  /** Tres `<Stat>`. */
  stats: React.ReactNode;
  /** La gráfica es baja: ocupa todo el ancho y los datos van debajo. */
  isWide?: boolean;
};

/**
 * Lo primero que se lee en una pantalla: una cifra, la gráfica que la explica y
 * tres datos de apoyo. Al recorrer la gráfica, la cifra pasa a ese punto.
 */
export function HeroPanel({
  label,
  title,
  hint,
  control,
  value,
  peers = [],
  note,
  children,
  stats,
  isWide,
}: HeroPanelProps) {
  const { formatAmount } = useAppSettings();
  const isLoading = value === null;
  // El tamaño sale de la cifra más larga: al recorrer la gráfica no cambia.
  const all = [value ?? 0, ...peers];
  const longest = Math.max(
    formatAmount(Math.max(...all)).length,
    formatAmount(Math.min(...all)).length,
  );

  return (
    <section
      aria-label={label}
      className={cn(
        "surface grid grid-cols-[minmax(0,1fr)] overflow-hidden",
        !isWide && "@4xl:grid-cols-[minmax(0,1fr)_16rem]",
      )}
    >
      <div className="flex min-w-0 flex-col overflow-clip pt-4">
        <div className="space-y-1 px-4">
          <div className="flex min-h-5 items-start justify-between gap-4">
            <div className="text-muted-foreground text-ui flex min-w-0 items-center gap-0.5">
              <h2 className="truncate">{title}</h2>
              {hint}
            </div>
            {/* El control es más alto que el título; no debe empujar la cifra. */}
            {control ? <div className="-my-1.5 shrink-0">{control}</div> : null}
          </div>
          {/* El mismo alto cargando, y aunque la cifra se achique. */}
          <div className="flex h-[calc(var(--text-hero)*1.3)] items-center">
            {isLoading ? (
              <Skeleton className="h-11 w-56" />
            ) : (
              <p
                className="text-hero -ml-0.5 font-medium tracking-tight"
                // Diez cifras no caben en un teléfono angosto: se achican.
                style={{
                  fontSize: `min(var(--text-hero), (100cqi - 2.25rem) / ${longest * FIGURE_CHAR})`,
                }}
              >
                {/* La misma cifra con otro valor rueda. La de otro mes o la de un
                    punto de la gráfica es otra: se cambia de golpe. */}
                <RollingMoney key={title} value={value} />
              </p>
            )}
          </div>
          {/* En un teléfono la nota pasa de una a dos líneas al recorrer la
              gráfica; con el lugar apartado no se mueve bajo el dedo. */}
          {note === undefined ? null : (
            <div className="min-h-10 @md:min-h-5">
              {isLoading ? (
                <Skeleton className="relative top-0.5 h-4 w-64 max-w-full" />
              ) : (
                note
              )}
            </div>
          )}
        </div>

        <div
          className={cn(
            "px-2 pb-2",
            note === undefined ? "mt-1" : "mt-1 @md:mt-4",
          )}
        >
          {children}
        </div>
      </div>

      <dl
        className={cn(
          "divide-y border-t @4xl:grid",
          isWide
            ? "@4xl:grid-cols-3 @4xl:divide-x @4xl:divide-y-0"
            : "@4xl:grid-rows-3 @4xl:border-t-0 @4xl:border-l",
        )}
      >
        {stats}
      </dl>
    </section>
  );
}
