# AGENTS.md

Guía de trabajo para agentes de código en este repositorio. `CLAUDE.md` apunta
aquí: este archivo es la fuente única.

## Qué es esto

App de control de gastos en español, personal o compartida. Stack T3: Next.js 15
(App Router), React 19, TypeScript, tRPC 11, Prisma, Tailwind v4 y shadcn/ui.
Los gastos se registran a mano, desde un ticket en el chat o solos si vienen de
una suscripción, y se revisan por periodo (mes fiscal configurable).

Es multi-tenant: todo dato pertenece a un espacio de trabajo, con una cuenta
dueña y miembros invitados. El plan se cobra por espacio.

## Comandos

```bash
pnpm dev
```

```bash
pnpm typecheck
```

```bash
pnpm lint
```

```bash
pnpm format:write
```

`pnpm check` corre lint y typecheck juntos. En Windows, si no hay `.env`
completo, antepon `SKIP_ENV_VALIDATION=1`. La base de datos se maneja con
`pnpm db:push` (desarrollo) y `pnpm db:studio`.

Antes de dar por terminado un cambio: `pnpm typecheck` y `pnpm lint` en verde.

## Mapa del código

| Ruta | Qué vive ahí |
| --- | --- |
| `src/app/(app)` | Pantallas con sesión y espacio. `page.tsx` precarga y monta una vista de `src/components/<módulo>`. |
| `src/app/(auth)` | Entrar, registrarse, recuperar la contraseña, alta de un espacio e invitación. |
| `src/components/<módulo>` | Vista de cada pantalla: `dashboard`, `expenses`, `subscriptions`, `income`, `categories`, `reports`, `chat`, `settings`. |
| `src/components/layout` | Shell: `Page`, sidebar, barra móvil, paleta ⌘K y atajos. |
| `src/components/common` | Piezas de producto: `HeroPanel`, `Panel`, `Stat`, `EmptyState`, `ErrorState`, `InfoHint`, filas de lista. |
| `src/components/forms` | Campos compartidos y `lazyForm`. |
| `src/components/charts` | Gráficas del producto. `bklit/` es código de terceros (MIT). |
| `src/components/ui` | Primitivas shadcn/ui. Ya están personalizadas, no las regeneres. |
| `src/server/api/routers` | Routers tRPC: validan, autorizan y llaman a un servicio. |
| `src/server/<dominio>` | Servicios: `workspace`, `billing`, `recurring`, `calendar`, `ledger`, `ai`, `email`, `auth`. |
| `src/lib` | Cálculo puro y formato, compartido por servidor y cliente. |
| `src/service-worker` | Lo que la PWA agrega al worker generado. |
| `prisma/schema.prisma` | Modelo de datos. |

## Convenciones

- **Idioma:** la interfaz y los comentarios están en español. Escribe comentarios
  sólo cuando expliquen un porqué que el código no dice; no narres lo obvio.
- **Respuestas de tRPC:** los procedimientos no lanzan, devuelven
  `{ error, result, status, message }`. En el cliente se lee `data?.result` y se
  valida con `isOkResult` de `src/lib/api-types.ts`. Sigue ese patrón al agregar
  procedimientos: el sobre lo arma `respond` de `src/server/api/contract.ts` y
  los servicios lanzan `DomainError`.
- **Acceso:** correo y contraseña. `src/server/auth/accounts.ts` comprueba quién
  es y `openSession` abre la sesión. Auth.js sólo la lee y la cierra: su
  proveedor de contraseñas no funciona con sesiones en la base. Quien opera la
  plataforma se reconoce con `isPlatformOwner`, nunca sólo por su correo: nadie
  comprueba que un correo sea de quien lo registró.
- **Alcance:** el espacio sale siempre de la sesión (`viewer`), nunca de la
  entrada, y va en el `where` de toda lectura y escritura. Lo ajeno responde 404.
  Escribir pide además `access.canWrite`.
- **Fechas:** un día sin hora es un `CivilDate` (`"2026-12-31"`) de
  `src/lib/civil-date.ts`. "Hoy" es el del espacio, no el del servidor.
- **Cobros recurrentes:** `materializeDueCharges` los registra al leer los
  movimientos. No hay cron.
- **Pantallas:** van dentro de `Page`, que pone título, periodo y acción; esa
  misma acción es el botón + del teléfono y la tecla `N`. Al cambiar de periodo
  se conservan los datos anteriores, atenuados.
- **Formularios:** se abren en `ResponsiveModal` y se cargan con `lazyForm`. Los
  avisos de guardar y deshacer salen de `withToasts`. Donde se revisa al salir
  del campo (acceso y Configuración), el mensaje va en `Field`, `SettingRow` o
  `HelpLine`, que le guardan su lugar: así no se corre el botón que se está
  presionando.
- **Parámetros de una sola vez** (`?nuevo=1`, `?pago=listo`): `useUrlParam`.
- **Diálogos de alta y edición:** un proveedor por entidad
  (`*-dialog-provider.tsx`) en el `layout.tsx` de su sección, nunca dentro de la
  pantalla. `loading.tsx` se desmonta al llegar la página y se llevaría un
  formulario abierto; por eso su contenido va en `LoadingScreen`, que no se puede
  tocar.
- **Foco:** `Dialog`, `Sheet` y `AlertDialog` lo devuelven a quien los abrió
  (`useReturnFocus`). El anillo sólo se ve al usar el teclado.
- **Salir con carga completa** (cambiar de cuenta o de espacio): `leaveTo`. La
  sesión vencida ya la atiende `src/trpc/gate-link.ts`.
- **Iconos:** `lucide-react` en todo el proyecto. Una sola familia, no mezcles.
- **Client vs Server:** el shell y las pantallas con datos en vivo son
  `"use client"` porque usan tRPC + React Query. Los `layout.tsx` se quedan como
  Server Components para exportar metadata.
- **Estados:** toda vista con datos necesita carga (skeleton con la forma del
  contenido final, no spinner), vacío (`EmptyState` con acción) y error. La carga
  es la misma vista con datos en `null`, no un dibujo aparte: así no puede
  desviarse.
- **Imports:** alias `~/` hacia `src/`.

## Sistema de diseño

Los tokens salen de `DESIGN.md` y viven en `src/styles/globals.css`. No pongas
colores, radios ni duraciones a mano en los componentes: usa los tokens.

**Color.** Paleta monocroma en el tono gris-violeta de marca (`#8e8ea0`,
oklch hue 285). Un solo acento en todo el producto. Los colores de categoría
vienen de la base de datos y son la única fuente de color saturado en pantalla;
por eso el chrome de la app se mantiene neutro.

Dos desviaciones deliberadas respecto a `DESIGN.md`, ambas por contraste:

1. El texto de cuerpo no usa `#8e8ea0` (3.2:1 sobre blanco, falla WCAG AA). El
   color de marca vive en anillos de foco, bordes y acentos; el texto usa un
   casi-negro del mismo tono.
2. El relleno de botón primario oscurece `#8e8ea0` hasta 5.2:1 con texto blanco.
   Mismo tono, más profundo.

**Forma (regla única, aplícala siempre).**

| Elemento | Radio | Clase |
| --- | --- | --- |
| Superficies: tarjetas, diálogos, hojas | 8px | `rounded-xl` / `rounded-lg` |
| Controles: botones, inputs, selects | 5px | `rounded-md` |
| Marcas pequeñas: checks, chips | 3px | `rounded-sm` |
| Avatares y puntos de color | círculo | `rounded-full` |

**Superficie.** El sistema no usa sombra para contenido en flujo: la jerarquía
viene del borde y del fondo. Las sombras se reservan para lo que flota de verdad
sobre el contenido (diálogos, popovers, dropdowns, el botón flotante móvil).

**Tipografía.** Space Grotesk vía `next/font` (auto-alojada, variable 300-700),
con la pila del sistema como respaldo. Es una desviación deliberada del
`system-ui` que pide `DESIGN.md`. Cuerpo 16px / 1.5. La jerarquía se controla
con peso y color, no con escalas gigantes ni `tracking-tight`. Hay utilidades
`text-display` (48/700) y `text-heading` (32/600) para títulos de página, y una
escala de producto: `text-ui` (13/20) para casi todo, `text-title` (15/22) para
paneles, `text-figure` (22/28) para datos y `text-hero` para la cifra principal,
una por pantalla.

Sus cifras son **proporcionales** por defecto (el `1` mide 404 unidades contra
638 del `0`), pero trae la feature `tnum`. Cualquier número que se lea en
columna o que cambie en vivo necesita `tabular-nums` de forma explícita, o los
montos bailan.

**Espaciado.** Rejilla de 8px: usa utilidades pares (`gap-2` 8px, `gap-4` 16px,
`gap-6` 24px, `gap-8` 32px). Evita `gap-3` / `p-3` en layout nuevo.

**Movimiento.** Depende de la frecuencia: lo que se repite todo el día no se
anima. Las duraciones de 400ms de `DESIGN.md` se quedaron sólo en las hojas.

- Con el teclado nada se anima, salvo los 200ms de las gráficas.
  `src/lib/input-mode.ts` deja en `<html data-input>` con qué se maneja la app y
  los estilos lo leen.
- Lo que flota (menús, popovers, tooltips, diálogos, hojas) lleva `.float`; las
  barras y marcas que cambian de valor, `.glide`. No escribas transiciones
  propias para eso.
- `ease-out` para lo que entra o responde, `ease-in-out` para lo que se mueve en
  pantalla y `ease-drawer` para hojas. Nunca `ease-in` ni `transition-all`.
- Presionar 150ms, flotantes 150 a 200, gráficas y barras 200 a 250, hojas 400.
- `MoneyFigure` es una cifra quieta: sigue al puntero o a lo que se escribe.
  `RollingMoney` rueda y es sólo para el total que cambia al guardar y el precio
  de un plan.
- Las piedras de `ZenStones` caen en el acceso y el alta. Donde se entra todos los
  días van con `isStill`.
- Con `prefers-reduced-motion` queda la opacidad y se va el desplazamiento.

**Gráficas.** Siempre de `src/components/charts`, sobre bklit. `useChartMotion`
da la duración y `chartMargin` el margen; el cursor no lleva recuadro, la lectura
sale en la cifra y en la leyenda. Cada una declara `accessibility`, con `startAt`
en hoy o en el mes elegido. Lo que se cambie dentro de `bklit/` se marca con
"Zen Expenses:".

**Puntero.** `hover:` sólo existe con ratón; con el dedo se ve al presionar. Los
selectores escritos a mano llevan `pointer-fine:`. Lo que se toca mide al menos
40px con `pointer-coarse:`.

**Modo oscuro.** Obligatorio y ya tokenizado. Cualquier cambio de color se
verifica en ambos modos antes de darse por hecho.

## Antes de cerrar un cambio de UI

- Contraste WCAG AA (4.5:1 texto normal) en claro y oscuro.
- Un solo acento, un solo sistema de radios, sin sombras en contenido en flujo.
- Estados de carga, vacío y error cubiertos.
- Sin em-dash (`—`) en texto visible: usa guion normal, coma o punto.
- Nada de números inventados con falsa precisión ni nombres genéricos de relleno.
- `pnpm typecheck` y `pnpm lint` en verde.

## Fuera de alcance

`DESIGN.md` incluye una skill de landing pages. Sus reglas de hero, eyebrows,
bento y marquees no aplican aquí: esto es UI de producto. Lo que sí aplica es la
paleta, la forma, el contraste, los estados y la lista de tells a evitar.
