# Zen Expenses

Control de gastos en español para una persona, una familia o un equipo.

- Gastos e ingresos por periodo, con día de corte propio y límite por categoría.
- Suscripciones que se registran solas como gasto el día del cobro, con
  recordatorio en Google Calendar.
- Reportes y un asistente que registra tickets desde una foto.
- Espacios de trabajo con miembros invitados y plan por Stripe.

Next.js 15, React 19, tRPC 11, Prisma con PostgreSQL, Auth.js, Tailwind v4,
shadcn/ui y gráficas de [bklit](https://ui.bklit.com).

## Empezar

1. Copia `.env.example` a `.env` y llénalo.
2. Instala, crea las tablas y arranca:

```bash
pnpm install
```

```bash
pnpm db:push
```

```bash
pnpm dev
```

3. Entra en `http://localhost:3000` y crea tu espacio.

### Si la base ya tenía gastos

Los datos anteriores a los espacios de trabajo no se pierden: quedan sin espacio
hasta que alguien los adopta.

1. Respalda la base y corre `pnpm db:push`. Avisa de índices únicos nuevos; es
   seguro aceptar porque sus columnas nacen vacías.
2. Pon tu correo en `PLATFORM_OWNER_EMAILS` y publica esta versión. La anterior
   sigue funcionando con las tablas nuevas, pero lo que registre después del paso
   3 queda sin espacio.
3. Entra con ese correo y crea tu primer espacio: se queda con todos los gastos,
   ingresos, categorías, clientes y la configuración.

## Servicios

Cada uno es opcional y se enciende con sus variables de `.env.example`.

**Google** (inicio de sesión y Calendar). En Google Cloud:

1. Activa la API de Google Calendar y crea un cliente OAuth de tipo web.
2. Agrega estas URL de redirección, una vez por cada origen:
   - `<origen>/api/auth/callback/google`
   - `<origen>/api/calendar/callback`
3. Agrega el permiso `calendar.app.created` a la pantalla de consentimiento y
   publícala. En modo de prueba, Google vence la conexión del calendario a los
   7 días.

La app sólo crea y edita su propio calendario; no puede leer la agenda.

**Resend** (enlaces de acceso e invitaciones). Verifica el dominio de
`EMAIL_FROM`.

**Stripe** (cobro por espacio):

1. Crea un producto con dos precios recurrentes, mensual y anual, y copia sus
   ids.
2. Crea un webhook hacia `<origen>/api/stripe/webhook` con estos eventos:
   `checkout.session.completed`, `customer.subscription.created`, `.updated`,
   `.deleted`, `.paused` y `.resumed`, `invoice.paid` e
   `invoice.payment_failed`.
3. Activa el portal de clientes: ahí se cancela, se cambia de plan y se cambia la
   tarjeta.

En local, `stripe listen --forward-to localhost:3000/api/stripe/webhook` da el
secreto del webhook.

**Vercel Blob** guarda las fotos de los tickets y **Vercel AI Gateway** mueve el
asistente. En un proyecto de Vercel, el gateway no necesita llave. En local,
copia las dos desde el panel.

## Desplegar

`pnpm build` no toca la base. Cuando cambie `prisma/schema.prisma`, corre
`pnpm db:push` contra la base de producción antes de publicar.

## Reglas del plan

Viven en `src/lib/plan.ts`. La prueba dura 14 días y es por cuenta, no por
espacio. Al terminar, el espacio queda en sólo lectura: los datos nunca se
esconden ni se borran. Los espacios de `PLATFORM_OWNER_EMAILS` no pagan.

## Desarrollo

Las convenciones y el sistema de diseño están en [AGENTS.md](AGENTS.md). Antes de
cerrar un cambio:

```bash
pnpm check
```
