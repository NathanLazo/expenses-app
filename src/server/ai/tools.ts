import "server-only";

import { tool } from "ai";
import { z } from "zod";

import { IncomeKind, PaymentMethod, RecurrenceUnit } from "@prisma/client";

import {
  toChatCategory,
  toChatExpense,
  toChatIncome,
} from "~/lib/chat-movements";
import {
  civilDayStart,
  civilToNoonUtc,
  civilToday,
  isCivilDate,
} from "~/lib/civil-date";
import { includesWords } from "~/lib/search-match";
import type { createCaller } from "~/server/api/root";

type Caller = ReturnType<typeof createCaller>;

const dateInput = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato YYYY-MM-DD")
  .refine(isCivilDate, "Esa fecha no existe en el calendario");

/** Rango opcional; sin él los procedimientos usan el ciclo vigente. */
const periodRange = {
  from: dateInput.optional().describe("Inicio del rango (inclusive)."),
  to: dateInput.optional().describe("Fin del rango (exclusive)."),
};

/**
 * El modelo puede alucinar un id: en vez de fallar con un error de base de
 * datos, devolvemos la lista válida para que reintente en el mismo turno.
 */
async function findCategory(caller: Caller, categoryId: string) {
  const response = await caller.useCategories.getAll();
  const categories = response.result ?? [];
  const match = categories.find((category) => category.id === categoryId);

  return match
    ? { category: toChatCategory(match), available: null }
    : { category: null, available: categories.map(toChatCategory) };
}

/**
 * Las tools del chat no reimplementan nada: llaman a los mismos procedimientos
 * tRPC que usa la interfaz. Así el chat y los formularios comparten validación,
 * permisos y limpieza de tickets huérfanos.
 *
 * El `caller` llega hecho desde la ruta, con la sesión de quien escribe: ninguna
 * tool recibe del modelo a qué espacio pertenece lo que toca.
 */
export function createChatTools({
  caller,
  timeZone,
  claim,
}: {
  caller: Caller;
  timeZone: string | null;
  /** Aparta una llamada; falso si ya se había ejecutado. */
  claim: (toolCallId: string) => Promise<boolean>;
}) {
  /** Mandar otra vez la misma confirmación no repite la acción. */
  const once =
    <Input, Output>(run: (input: Input) => Promise<Output>) =>
    async (input: Input, { toolCallId }: { toolCallId: string }) =>
      (await claim(toolCallId))
        ? run(input)
        : { ok: false as const, error: "Esta acción ya se había hecho." };

  /** Qué día fue, según el calendario de quien pregunta. */
  const toDay = (date: Date) => civilToday(timeZone, date);

  const resolveRange = (input: { from?: string; to?: string }) => ({
    from: input.from ? civilDayStart(input.from, timeZone) : undefined,
    to: input.to ? civilDayStart(input.to, timeZone) : undefined,
  });

  return {
    listCategories: tool({
      description:
        "Lista las categorías con su límite y lo gastado en el periodo. Úsala si necesitas ids frescos o el usuario pregunta por sus categorías.",
      inputSchema: z.object({}),
      execute: async () => {
        const response = await caller.useCategories.getAll();

        return {
          categories: (response.result ?? []).map((category) => ({
            id: category.id,
            name: category.name,
            icon: category.icon,
            color: category.color,
            limit: category.budget,
            spentThisPeriod: category.spent,
            expenseCount: category._count.expenses,
          })),
        };
      },
    }),

    getPeriodSummary: tool({
      description:
        "Totales del periodo: lo gastado con su desglose por categoría y sus límites, lo cobrado con su IVA e ISR, y el balance entre ambos. Sin rango usa el ciclo vigente.",
      inputSchema: z.object(periodRange),
      execute: async (input) => {
        const range = resolveRange(input);
        const [response, incomeResponse] = await Promise.all([
          caller.useExpenses.getPeriodStats(range),
          caller.useIncomes.getPeriodStats(range),
        ]);

        if (!response.result) {
          return {
            ok: false as const,
            error: "No se pudo calcular el resumen del periodo.",
          };
        }

        const income = incomeResponse.result;

        return {
          ok: true as const,
          from: toDay(response.result.from),
          to: toDay(response.result.to),
          totalSpent: response.result.totalSpent,
          expenseCount: response.result.expenseCount,
          income: {
            net: income?.net ?? 0,
            base: income?.base ?? 0,
            iva: income?.iva ?? 0,
            isr: income?.isr ?? 0,
            count: income?.incomeCount ?? 0,
          },
          /** Neto cobrado menos gastado: el dinero que sobra del periodo. */
          balance: (income?.net ?? 0) - response.result.totalSpent,
          byCategory: response.result.categoryStats
            .map((stat) => ({
              categoryId: stat.category.id,
              name: stat.category.name,
              icon: stat.category.icon,
              color: stat.category.color,
              limit: stat.category.budget,
              total: stat.total,
              count: stat.count,
            }))
            .sort((a, b) => b.total - a.total),
        };
      },
    }),

    listExpenses: tool({
      description:
        "Busca gastos del periodo. Filtra por categoría y por texto en la descripción. Úsala antes de editar o borrar para obtener el id correcto.",
      inputSchema: z.object({
        ...periodRange,
        categoryId: z.string().optional(),
        search: z
          .string()
          .optional()
          .describe(
            "Texto a buscar en la descripción o el nombre de categoría.",
          ),
        limit: z.number().int().min(1).max(50).default(10),
      }),
      execute: async ({ categoryId, search, limit, ...range }) => {
        const response = await caller.useExpenses.getAll({
          ...resolveRange(range),
          categoryId,
        });

        const expenses = (response.result ?? []).filter((expense) =>
          includesWords(
            `${expense.description ?? ""} ${expense.category.name}`,
            search ?? "",
          ),
        );

        return {
          total: expenses.length,
          expenses: expenses
            .slice(0, limit)
            .map((expense) => toChatExpense(expense, timeZone)),
        };
      },
    }),

    createExpense: tool({
      description:
        "Registra un gasto nuevo. Pasa `image` con la URL del ticket cuando el usuario haya adjuntado una foto, para que quede guardada en el gasto.",
      inputSchema: z.object({
        amount: z.number().positive().describe("Monto total del gasto."),
        iva: z
          .number()
          .nonnegative()
          .optional()
          .describe(
            "IVA acreditable YA INCLUIDO en `amount`, sólo si el gasto está facturado. De un total de 1160 son 160, no 185.60.",
          ),
        categoryId: z
          .string()
          .describe(
            "Id de una categoría existente, tal cual aparece en la lista.",
          ),
        date: dateInput.describe("Fecha del gasto. Usa hoy si no la sabes."),
        description: z
          .string()
          .max(120)
          .optional()
          .describe("Comercio o concepto, por ejemplo 'Súper del sábado'."),
        image: z
          .string()
          .url()
          .optional()
          .describe("URL de la foto del ticket que adjuntó el usuario."),
      }),
      execute: once(
        async ({ amount, iva, categoryId, date, description, image }) => {
          const { category, available } = await findCategory(
            caller,
            categoryId,
          );

          if (!category) {
            return {
              ok: false as const,
              error: "No existe esa categoría. Elige una de la lista.",
              availableCategories: available,
            };
          }

          const response = await caller.useExpenses.create({
            amount,
            iva: iva ?? null,
            description: description ?? null,
            date: civilToNoonUtc(date),
            categoryId,
            image: image ?? null,
          });

          if (!response.result) {
            return {
              ok: false as const,
              error: response.message,
            };
          }

          return {
            ok: true as const,
            expense: toChatExpense({ ...response.result, category }, timeZone),
          };
        },
      ),
    }),

    updateExpense: tool({
      description:
        "Modifica un gasto existente. Manda sólo los campos que cambian; obtén el id con listExpenses.",
      inputSchema: z.object({
        id: z.string(),
        amount: z.number().positive().optional(),
        categoryId: z.string().optional(),
        date: dateInput.optional(),
        description: z.string().max(120).nullable().optional(),
      }),
      execute: once(async ({ id, amount, categoryId, date, description }) => {
        if (categoryId) {
          const { category, available } = await findCategory(
            caller,
            categoryId,
          );
          if (!category) {
            return {
              ok: false as const,
              error: "No existe esa categoría. Elige una de la lista.",
              availableCategories: available,
            };
          }
        }

        const previous = await caller.useExpenses.getOne({ id });
        if (!previous.result) {
          return { ok: false as const, error: previous.message };
        }

        const response = await caller.useExpenses.update({
          id,
          amount,
          categoryId,
          date: date ? civilToNoonUtc(date) : undefined,
          description,
        });

        if (!response.result) {
          return {
            ok: false as const,
            error: response.message,
          };
        }

        return {
          ok: true as const,
          previous: toChatExpense(previous.result, timeZone),
          expense: toChatExpense(response.result, timeZone),
        };
      }),
    }),

    deleteExpense: tool({
      description:
        "Elimina un gasto de forma permanente. Obtén el id con listExpenses y confirma con el usuario qué gasto es.",
      inputSchema: z.object({
        id: z.string(),
        /** Sólo para que la tarjeta de confirmación diga qué se va a borrar. */
        label: z
          .string()
          .describe(
            "Descripción corta del gasto, para mostrarla al confirmar.",
          ),
      }),
      execute: once(async ({ id }) => {
        const response = await caller.useExpenses.delete({ id });

        if (!response.result) {
          return { ok: false as const, error: response.message };
        }

        return {
          ok: true as const,
          expense: toChatExpense(response.result, timeZone),
        };
      }),
    }),

    /* ------------------------------------------------------------- ingresos */

    listIncomes: tool({
      description:
        "Busca ingresos cobrados en el periodo. Úsala antes de editar o borrar para obtener el id correcto.",
      inputSchema: z.object({
        ...periodRange,
        search: z
          .string()
          .optional()
          .describe("Texto a buscar en el concepto, el cliente o el proyecto."),
        clientId: z.string().optional(),
        kind: z.nativeEnum(IncomeKind).optional(),
        limit: z.number().int().min(1).max(50).default(10),
      }),
      execute: async ({ search, limit, clientId, kind, ...range }) => {
        const response = await caller.useIncomes.getAll({
          ...resolveRange(range),
          clientId,
          kind,
        });

        const incomes = (response.result ?? []).filter((income) =>
          includesWords(
            [income.description, income.client?.name, income.project].join(" "),
            search ?? "",
          ),
        );

        return {
          total: incomes.length,
          incomes: incomes
            .slice(0, limit)
            .map((income) => toChatIncome(income, timeZone)),
        };
      },
    }),

    createIncome: tool({
      description:
        "Registra un cobro. `amount` es la BASE antes de impuestos: en una factura es el subtotal, nunca el total. `iva` e `isr` van aparte y son opcionales. Pasa `image` con la URL de la factura cuando el usuario haya adjuntado una foto.",
      inputSchema: z.object({
        amount: z
          .number()
          .positive()
          .describe(
            "Lo cobrado antes de impuestos. En una factura es el subtotal, no el total ni el depósito.",
          ),
        iva: z
          .number()
          .nonnegative()
          .optional()
          .describe(
            "IVA trasladado, el que se suma a la base. Omítelo si el cobro no se facturó.",
          ),
        isr: z
          .number()
          .nonnegative()
          .optional()
          .describe(
            "ISR retenido por quien paga, el que se resta. Omítelo si no hubo retención.",
          ),
        date: dateInput.describe("Fecha del cobro. Usa hoy si no la sabes."),
        description: z
          .string()
          .max(120)
          .optional()
          .describe("Concepto o cliente, por ejemplo 'Factura 128, rediseño'."),
        image: z
          .string()
          .url()
          .optional()
          .describe("URL de la foto de la factura que adjuntó el usuario."),
        clientId: z
          .string()
          .optional()
          .describe("Id de un cliente existente, obtenido con listClients."),
        kind: z
          .nativeEnum(IncomeKind)
          .optional()
          .describe(
            "Tipo de ingreso. Si hay ISR retenido casi siempre es HONORARIOS.",
          ),
        project: z
          .string()
          .max(60)
          .optional()
          .describe(
            "Trabajo al que pertenece el cobro, si el usuario lo nombra.",
          ),
        paymentMethod: z.nativeEnum(PaymentMethod).optional(),
      }),
      execute: once(
        async ({
          amount,
          iva,
          isr,
          date,
          description,
          image,
          clientId,
          kind,
          project,
          paymentMethod,
        }) => {
          const response = await caller.useIncomes.create({
            amount,
            iva: iva ?? null,
            isr: isr ?? null,
            description: description ?? null,
            image: image ?? null,
            date: civilToNoonUtc(date),
            clientId: clientId ?? null,
            kind,
            project: project ?? null,
            paymentMethod: paymentMethod ?? null,
          });

          if (!response.result) {
            return { ok: false as const, error: response.message };
          }

          return {
            ok: true as const,
            income: toChatIncome(response.result, timeZone),
          };
        },
      ),
    }),

    updateIncome: tool({
      description:
        "Modifica un ingreso existente. Manda sólo los campos que cambian; obtén el id con listIncomes. Manda null en `iva` o `isr` para borrar ese impuesto.",
      inputSchema: z.object({
        id: z.string(),
        amount: z.number().positive().optional(),
        iva: z.number().nonnegative().nullable().optional(),
        isr: z.number().nonnegative().nullable().optional(),
        date: dateInput.optional(),
        description: z.string().max(120).nullable().optional(),
        clientId: z.string().nullable().optional(),
        kind: z.nativeEnum(IncomeKind).optional(),
        project: z.string().max(60).nullable().optional(),
        paymentMethod: z.nativeEnum(PaymentMethod).nullable().optional(),
      }),
      execute: once(
        async ({
          id,
          amount,
          iva,
          isr,
          date,
          description,
          clientId,
          kind,
          project,
          paymentMethod,
        }) => {
          const previous = await caller.useIncomes.getOne({ id });
          if (!previous.result) {
            return { ok: false as const, error: previous.message };
          }

          const response = await caller.useIncomes.update({
            id,
            amount,
            iva,
            isr,
            date: date ? civilToNoonUtc(date) : undefined,
            description,
            clientId,
            kind,
            project,
            paymentMethod,
          });

          if (!response.result) {
            return { ok: false as const, error: response.message };
          }

          return {
            ok: true as const,
            previous: toChatIncome(previous.result, timeZone),
            income: toChatIncome(response.result, timeZone),
          };
        },
      ),
    }),

    deleteIncome: tool({
      description:
        "Elimina un ingreso de forma permanente. Obtén el id con listIncomes y confirma con el usuario cuál es.",
      inputSchema: z.object({
        id: z.string(),
        /** Sólo para que la tarjeta de confirmación diga qué se va a borrar. */
        label: z
          .string()
          .describe("Concepto corto del ingreso, para mostrarlo al confirmar."),
      }),
      execute: once(async ({ id }) => {
        const response = await caller.useIncomes.delete({ id });

        if (!response.result) {
          return {
            ok: false as const,
            error: response.message,
          };
        }

        return {
          ok: true as const,
          income: toChatIncome(response.result, timeZone),
        };
      }),
    }),

    /* ------------------------------------------------------------- clientes */

    listClients: tool({
      description:
        "Lista los clientes con lo que te dejaron en el periodo. Úsala para obtener el id antes de registrar un ingreso a nombre de alguien.",
      inputSchema: z.object({}),
      execute: async () => {
        const response = await caller.useClients.getAll();

        return {
          clients: (response.result ?? []).map((client) => ({
            id: client.id,
            name: client.name,
            icon: client.icon,
            color: client.color,
            netThisPeriod: client.periodTotals.net,
            countThisPeriod: client.periodCount,
          })),
        };
      },
    }),

    createClient: tool({
      description:
        "Crea un cliente. Úsala sólo cuando ninguno de los existentes sea el mismo; revisa antes con listClients para no duplicar.",
      inputSchema: z.object({
        name: z.string().min(1).max(60),
        icon: z.string().default("💼").describe("Un solo emoji."),
        color: z
          .string()
          .regex(/^#[0-9a-fA-F]{6}$/)
          .default("#3B82F6"),
      }),
      execute: once(async (input) => {
        const response = await caller.useClients.create(input);

        if (!response.result) {
          return { ok: false as const, error: response.message };
        }

        return {
          ok: true as const,
          client: {
            id: response.result.id,
            name: response.result.name,
            icon: response.result.icon,
            color: response.result.color,
          },
        };
      }),
    }),

    /* ------------------------------------------------------------- análisis */

    getTrend: tool({
      description:
        "Compara varios periodos entre sí: ingreso, gasto y balance de los últimos N ciclos. Úsala para cualquier pregunta de evolución, tendencia o comparación contra meses anteriores.",
      inputSchema: z.object({
        count: z
          .number()
          .int()
          .min(1)
          .max(24)
          .default(6)
          .describe("Cuántos ciclos traer, contando hacia atrás."),
      }),
      execute: async ({ count }) => {
        const response = await caller.useAnalytics.getTrend({ count });

        if (!response.result) {
          return { ok: false as const, error: response.message };
        }

        return {
          ok: true as const,
          cycles: response.result.cycles.map((cycle) => ({
            label: cycle.label,
            from: cycle.startsOn,
            to: cycle.endsOn,
            spent: cycle.expenses.total,
            // La parte que registraron las suscripciones.
            recurringSpent: cycle.expenses.recurring,
            expenseCount: cycle.expenses.count,
            incomeNet: cycle.income.net,
            incomeBase: cycle.income.base,
            iva: cycle.income.iva,
            isr: cycle.income.isr,
            incomeCount: cycle.income.count,
            balance: cycle.balance,
            // Sin esto el modelo compararía medio ciclo contra ciclos completos
            // y anunciaría una caída que no existe.
            isPartial: cycle.isPartial,
          })),
        };
      },
    }),

    getIncomeByClient: tool({
      description:
        "Reparto del ingreso del periodo por cliente, con su peso en el total. Úsala para 'qué cliente me deja más' o preguntas de concentración.",
      inputSchema: z.object(periodRange),
      execute: async (input) => {
        const response = await caller.useAnalytics.getIncomeByClient(
          resolveRange(input),
        );

        if (!response.result) {
          return { ok: false as const, error: response.message };
        }

        return {
          ok: true as const,
          totalNet: response.result.totals.net,
          clients: response.result.clients.map((client) => ({
            id: client.clientId,
            icon: client.icon,
            color: client.color,
            name: client.name,
            count: client.count,
            net: client.net,
            iva: client.iva,
            isr: client.isr,
            sharePercent: Math.round(client.share * 10) / 10,
          })),
        };
      },
    }),

    getTaxReserve: tool({
      description:
        "Cuánto del saldo NO es del usuario porque se le debe al SAT. Es una estimación de reserva, nunca un cálculo fiscal: respeta al pie de la letra las salvedades que devuelve.",
      inputSchema: z.object(periodRange),
      execute: async (input) => {
        const response = await caller.useAnalytics.getTaxReserve(
          resolveRange(input),
        );

        if (!response.result) {
          return { ok: false as const, error: response.message };
        }

        const reserve = response.result;
        return {
          ok: true as const,
          reservaSugerida: reserve.reservaSugerida,
          ivaTrasladadoCobrado: reserve.ivaTrasladadoCobrado,
          ivaAcreditableCapturado: reserve.ivaAcreditableCapturado,
          isrRetenido: reserve.isrRetenido,
          coverage: reserve.coverage,
          isFiscalCalculation: reserve.isFiscalCalculation,
          disclaimers: reserve.disclaimers,
        };
      },
    }),

    /* ------------------------------------------------------- suscripciones */

    listSubscriptions: tool({
      description:
        "Lista las suscripciones y pagos fijos del espacio, con su próximo cobro y lo que cuestan al año.",
      inputSchema: z.object({}),
      execute: async () => {
        const response = await caller.useRecurring.getAll();

        return {
          subscriptions: (response.result ?? []).map((item) => ({
            id: item.id,
            name: item.name,
            amount: item.amount,
            unit: item.unit,
            every: item.every,
            nextOn: item.nextOn,
            status: item.status,
            yearlyAmount: Math.round(item.yearlyAmount * 100) / 100,
            category: item.category,
          })),
        };
      },
    }),

    createSubscription: tool({
      description:
        "Registra algo que se cobra solo cada cierto tiempo. Cada cobro se vuelve un gasto cuando llega su fecha.",
      inputSchema: z.object({
        name: z.string().min(1).max(60).describe("Por ejemplo 'Netflix'."),
        amount: z.number().positive().describe("Lo que se paga en cada cobro."),
        categoryId: z
          .string()
          .describe(
            "Id de una categoría existente, tal cual aparece en la lista.",
          ),
        unit: z.nativeEnum(RecurrenceUnit),
        every: z
          .number()
          .int()
          .min(1)
          .max(24)
          .default(1)
          .describe("Cada cuántas unidades. Trimestral es MONTH con 3."),
        firstOn: dateInput.describe("Fecha del próximo cobro."),
      }),
      execute: once(async (input) => {
        const { category, available } = await findCategory(
          caller,
          input.categoryId,
        );
        if (!category) {
          return {
            ok: false as const,
            error: "No existe esa categoría. Elige una de la lista.",
            availableCategories: available,
          };
        }

        const response = await caller.useRecurring.create(input);
        if (!response.result) {
          return { ok: false as const, error: response.message };
        }

        const { id, name, amount, unit, every } = response.result;
        return {
          ok: true as const,
          subscription: {
            id,
            name,
            amount,
            unit,
            every,
            firstOn: input.firstOn,
            category,
          },
        };
      }),
    }),

    createCategory: tool({
      description:
        "Crea una categoría nueva. Úsala sólo cuando ninguna de las existentes encaje con el gasto.",
      inputSchema: z.object({
        name: z.string().min(1).max(40),
        icon: z.string().describe("Un solo emoji, por ejemplo 🍔."),
        color: z
          .string()
          .regex(/^#[0-9a-fA-F]{6}$/)
          .describe("Color en hexadecimal, por ejemplo #3B82F6."),
        limit: z
          .number()
          .positive()
          .optional()
          .describe("Límite de gasto por periodo, si el usuario lo menciona."),
      }),
      execute: once(async ({ limit, ...input }) => {
        const response = await caller.useCategories.create({
          ...input,
          budget: limit,
        });

        if (!response.result) {
          return {
            ok: false as const,
            error: response.message,
          };
        }

        return {
          ok: true as const,
          category: {
            id: response.result.id,
            name: response.result.name,
            icon: response.result.icon,
            color: response.result.color,
            limit: response.result.budget,
          },
        };
      }),
    }),
  };
}

/**
 * Toda escritura la confirma la persona. Antes de pedírsela se revisa que lo
 * señalado exista: un id inventado se le regresa al modelo para que lo corrija
 * en el mismo turno, en vez de enseñar una tarjeta que va a fallar.
 */
export function createToolApproval(caller: Caller) {
  const denied = (reason: string) => ({ type: "denied" as const, reason });

  const withCategory = async ({ categoryId }: { categoryId?: string }) => {
    if (!categoryId) return "user-approval" as const;
    const { available } = await findCategory(caller, categoryId);
    return available
      ? denied(
          `No existe la categoría "${categoryId}". Usa uno de estos ids: ${available
            .map(({ id, name }) => `${id} (${name})`)
            .join(", ")}.`,
        )
      : ("user-approval" as const);
  };

  const expense = async ({ id }: { id: string }) => {
    const { result, message } = await caller.useExpenses.getOne({ id });
    return result ? ("user-approval" as const) : denied(message);
  };

  const income = async ({ id }: { id: string }) => {
    const { result, message } = await caller.useIncomes.getOne({ id });
    return result ? ("user-approval" as const) : denied(message);
  };

  return {
    createExpense: withCategory,
    updateExpense: async (input: { id: string; categoryId?: string }) => {
      const status = await expense(input);
      return status === "user-approval" ? withCategory(input) : status;
    },
    deleteExpense: expense,
    createIncome: "user-approval",
    updateIncome: income,
    deleteIncome: income,
    createCategory: "user-approval",
    createClient: "user-approval",
    createSubscription: withCategory,
  } as const;
}
