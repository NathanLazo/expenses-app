import { IncomeKind, type PrismaClient } from "@prisma/client";
import { z } from "zod";

import {
  addCivilDays,
  civilDaysBetween,
  civilDayStart,
  civilToday,
} from "~/lib/civil-date";
import { bucketByCycle, buildCycleSeries } from "~/lib/cycles";
import { roundToCents, roundTotals, sumIncomeTotals } from "~/lib/income";
import { DomainError, respond } from "~/server/api/contract";
import {
  getCycleStartDay,
  periodInput,
  resolvePeriod,
} from "~/server/api/period";
import { createTRPCRouter, ledgerProcedure } from "~/server/api/trpc";
import { listUpcomingCharges } from "~/server/recurring/service";
import type { Viewer } from "~/server/workspace/viewer";
import { expenseInclude } from "./expenses";

const SIN_CLIENTE = "__sin_cliente__";
const RECENT_EXPENSES = 6;
/** Los próximos cobros se asoman al mes siguiente: a fin de mes, los que
 *  importan son los del día 1. */
const NEXT_CHARGES = 6;
const CHARGES_AHEAD_MS = 45 * 24 * 60 * 60 * 1000;

const sumAmounts = (rows: { amount: number }[]) =>
  roundToCents(rows.reduce((total, { amount }) => total + amount, 0));

const seriesInput = z.object({
  // El tope no es decorativo: sin él, un `count` grande genera un span de
  // décadas y una consulta sin techo.
  count: z.number().int().min(1).max(24).default(6),
  /** Ciclo en el que termina la serie; por defecto, el vigente. */
  anchor: z
    .object({
      month: z.number().int().min(0).max(11),
      year: z.number().int().min(2000).max(2100),
    })
    .optional(),
});

/** Los ciclos de una serie y el rango que los cubre todos. El corte se lee una
 *  vez y lo demás se deriva en memoria. */
async function readSeries(
  db: PrismaClient,
  { workspaceId, timeZone }: Viewer,
  { count, anchor }: z.output<typeof seriesInput>,
) {
  const cycleStartDay = await getCycleStartDay(db, workspaceId);
  const cycles = buildCycleSeries(cycleStartDay, { count, anchor, timeZone });

  const first = cycles[0];
  const last = cycles.at(-1);
  if (!first || !last) {
    throw new DomainError(
      "INTERNAL_ERROR",
      "No se pudo construir la serie de periodos",
    );
  }
  return { cycleStartDay, cycles, span: { gte: first.from, lt: last.to } };
}

/** ¿Nadie ha registrado nada en este espacio? */
async function isUntouched(db: PrismaClient, workspaceId: string) {
  const query = { where: { workspaceId }, select: { id: true } };
  const found = await Promise.all([
    db.expense.findFirst(query),
    db.income.findFirst(query),
    db.recurringExpense.findFirst(query),
  ]);
  return found.every((row) => row === null);
}

export const useAnalytics = createTRPCRouter({
  /**
   * Todo lo que pinta la pantalla de inicio, en una sola consulta: así aparece
   * completa de una vez en vez de armarse por pedazos.
   *
   * Los movimientos por día viajan como filas `{ date, amount }` y los agrupa el
   * navegador: qué día fue depende de la zona horaria de quien mira.
   */
  getOverview: ledgerProcedure
    .input(
      z.object({
        from: z.date(),
        to: z.date(),
        /** Periodo anterior, contra el que se compara. */
        previousFrom: z.date(),
      }),
    )
    .query(({ input, ctx }) =>
      respond(
        { ok: "Resumen del periodo", error: "No se pudo armar el resumen" },
        async () => {
          const { workspaceId, timeZone } = ctx.viewer;
          const current = { gte: input.from, lt: input.to };
          const previous = { gte: input.previousFrom, lt: input.from };

          const now = new Date();
          const isOpen = input.from <= now && now < input.to;
          const day = (instant: Date) => civilToday(timeZone, instant);
          // Un periodo abierto se compara contra el anterior a la misma altura:
          // medio mes contra un mes completo siempre parecería un ahorro.
          const previousUntil = isOpen
            ? civilDayStart(
                addCivilDays(
                  day(input.previousFrom),
                  civilDaysBetween(day(input.from), day(now)) + 1,
                ),
                timeZone,
              )
            : input.from;
          const horizon = new Date(
            Math.max(input.to.getTime(), now.getTime() + CHARGES_AHEAD_MS),
          );

          const [
            daily,
            previousDaily,
            groups,
            previousGroups,
            categories,
            incomes,
            previousIncomes,
            recent,
            nextCharges,
          ] = await Promise.all([
            ctx.db.expense.findMany({
              where: { workspaceId, date: current },
              select: { date: true, amount: true, chargeOn: true },
              orderBy: { date: "asc" },
            }),
            ctx.db.expense.findMany({
              where: { workspaceId, date: previous },
              select: { date: true, amount: true },
              orderBy: { date: "asc" },
            }),
            ctx.db.expense.groupBy({
              by: ["categoryId"],
              where: { workspaceId, date: current },
              _sum: { amount: true },
              _count: { _all: true },
            }),
            ctx.db.expense.groupBy({
              by: ["categoryId"],
              where: {
                workspaceId,
                date: {
                  gte: input.previousFrom,
                  lt: previousUntil < input.from ? previousUntil : input.from,
                },
              },
              _sum: { amount: true },
            }),
            ctx.db.category.findMany({
              where: { workspaceId },
              select: {
                id: true,
                name: true,
                icon: true,
                color: true,
                budget: true,
              },
            }),
            ctx.db.income.findMany({
              where: { workspaceId, date: current },
              select: { amount: true, iva: true, isr: true },
            }),
            ctx.db.income.findMany({
              where: { workspaceId, date: previous },
              select: { amount: true, iva: true, isr: true },
            }),
            ctx.db.expense.findMany({
              where: { workspaceId, date: current },
              include: expenseInclude,
              orderBy: [{ date: "desc" }, { createdAt: "desc" }],
              take: RECENT_EXPENSES,
            }),
            isOpen ? listUpcomingCharges(ctx.db, ctx.viewer, horizon) : [],
          ]);

          const endsOn = day(input.to);
          const upcoming = nextCharges.filter(
            ({ chargeOn }) => chargeOn < endsOn,
          );

          const spentBy = new Map(
            groups.map((group) => [
              group.categoryId,
              { total: group._sum.amount ?? 0, count: group._count._all },
            ]),
          );
          const previousBy = new Map(
            previousGroups.map((group) => [
              group.categoryId,
              group._sum.amount ?? 0,
            ]),
          );

          const hasRows = [
            daily,
            previousDaily,
            incomes,
            previousIncomes,
            nextCharges,
          ].some((rows) => rows.length > 0);

          return {
            /** Un espacio sin estrenar. Sólo se averigua si no hay nada que
             *  mostrar. */
            isNew: !hasRows && (await isUntouched(ctx.db, workspaceId)),
            spent: sumAmounts(daily),
            expenseCount: daily.length,
            previousSpent: sumAmounts(previousDaily),
            income: {
              ...roundTotals(sumIncomeTotals(incomes)),
              count: incomes.length,
            },
            previousIncome: roundTotals(sumIncomeTotals(previousIncomes)),
            daily: daily.map(({ date, amount, chargeOn }) => ({
              date,
              amount,
              /** Lo registró una suscripción. */
              isRecurring: chargeOn !== null,
            })),
            previousDaily,
            categories: categories
              .map((category) => ({
                ...category,
                total: roundToCents(spentBy.get(category.id)?.total ?? 0),
                count: spentBy.get(category.id)?.count ?? 0,
                /** Si el periodo sigue abierto, hasta el mismo día. */
                previousTotal: roundToCents(previousBy.get(category.id) ?? 0),
              }))
              .sort((a, b) => b.total - a.total),
            recent,
            /** Los que faltan dentro del periodo. */
            upcoming,
            upcomingTotal: sumAmounts(upcoming),
            /** Los siguientes, caigan o no en el periodo. */
            nextCharges: nextCharges.slice(0, NEXT_CHARGES),
          };
        },
      ),
    ),

  /**
   * Serie de los últimos N ciclos. Los movimientos se traen con dos consultas
   * que cubren todo el rango y se reparten después.
   */
  getTrend: ledgerProcedure.input(seriesInput).query(({ input, ctx }) =>
    respond(
      { ok: "Tendencia", error: "No se pudo calcular la tendencia" },
      async () => {
        const { workspaceId } = ctx.viewer;
        const { cycleStartDay, cycles, span } = await readSeries(
          ctx.db,
          ctx.viewer,
          input,
        );

        // `select` estrecho a propósito: la tendencia no desglosa por
        // categoría, así que traer la relación multiplicaría el payload.
        const [expenses, incomes] = await Promise.all([
          ctx.db.expense.findMany({
            where: { workspaceId, date: span },
            select: { date: true, amount: true, chargeOn: true },
          }),
          ctx.db.income.findMany({
            where: { workspaceId, date: span },
            select: { date: true, amount: true, iva: true, isr: true },
          }),
        ]);

        const expenseBuckets = bucketByCycle(
          expenses,
          cycles,
          (row) => row.date,
        );
        const incomeBuckets = bucketByCycle(incomes, cycles, (row) => row.date);

        return {
          cycleStartDay,
          cycles: cycles.map((cycle, index) => {
            const cycleExpenses = expenseBuckets[index] ?? [];
            const cycleIncomes = incomeBuckets[index] ?? [];

            const spent = sumAmounts(cycleExpenses);
            const income = roundTotals(sumIncomeTotals(cycleIncomes));

            return {
              ...cycle,
              expenses: {
                total: spent,
                count: cycleExpenses.length,
                /** La parte que cobraron las suscripciones. */
                recurring: sumAmounts(
                  cycleExpenses.filter(({ chargeOn }) => chargeOn !== null),
                ),
              },
              income: { ...income, count: cycleIncomes.length },
              balance: roundToCents(income.net - spent),
            };
          }),
        };
      },
    ),
  ),

  /**
   * Lo cobrado en cada ciclo, separado por cliente. Viaja ya sumado: filtrar por
   * cliente no vuelve a consultar y no hay que mandar un año de movimientos.
   */
  getIncomeHistory: ledgerProcedure.input(seriesInput).query(({ input, ctx }) =>
    respond(
      {
        ok: "Historial de ingresos",
        error: "No se pudo calcular el historial de ingresos",
      },
      async () => {
        const { cycles, span } = await readSeries(ctx.db, ctx.viewer, input);
        const incomes = await ctx.db.income.findMany({
          where: { workspaceId: ctx.viewer.workspaceId, date: span },
          select: {
            date: true,
            amount: true,
            iva: true,
            isr: true,
            clientId: true,
          },
        });
        const buckets = bucketByCycle(incomes, cycles, (row) => row.date);

        return cycles.map((cycle, index) => {
          const byClient = new Map<string | null, typeof incomes>();
          for (const income of buckets[index] ?? []) {
            const rows = byClient.get(income.clientId);
            if (rows) rows.push(income);
            else byClient.set(income.clientId, [income]);
          }
          return {
            ...cycle,
            clients: Array.from(byClient, ([clientId, rows]) => ({
              clientId,
              count: rows.length,
              ...roundTotals(sumIncomeTotals(rows)),
            })),
          };
        });
      },
    ),
  ),

  /** Lo gastado en cada ciclo por categoría: dice si un límite es realista. */
  getCategoryHistory: ledgerProcedure
    .input(seriesInput)
    .query(({ input, ctx }) =>
      respond(
        {
          ok: "Historial por categoría",
          error: "No se pudo calcular el historial por categoría",
        },
        async () => {
          const { cycles, span } = await readSeries(ctx.db, ctx.viewer, input);
          const expenses = await ctx.db.expense.findMany({
            where: { workspaceId: ctx.viewer.workspaceId, date: span },
            select: { date: true, amount: true, categoryId: true },
          });
          const buckets = bucketByCycle(expenses, cycles, (row) => row.date);

          return cycles.map((cycle, index) => {
            const spent = new Map<string, number>();
            for (const { categoryId, amount } of buckets[index] ?? []) {
              spent.set(categoryId, (spent.get(categoryId) ?? 0) + amount);
            }
            return {
              ...cycle,
              categories: Array.from(spent, ([categoryId, total]) => ({
                categoryId,
                total: roundToCents(total),
              })),
            };
          });
        },
      ),
    ),

  /** Reparto del ingreso del periodo por cliente, ya ordenado y con su peso. */
  getIncomeByClient: ledgerProcedure
    .input(periodInput.extend({ kind: z.nativeEnum(IncomeKind).optional() }))
    .query(({ input, ctx }) =>
      respond(
        {
          ok: "Ingreso por cliente",
          error: "No se pudo calcular el ingreso por cliente",
        },
        async () => {
          const { workspaceId } = ctx.viewer;
          const { from, to } = await resolvePeriod(ctx.db, ctx.viewer, input);

          const incomes = await ctx.db.income.findMany({
            where: {
              workspaceId,
              date: { gte: from, lt: to },
              kind: input.kind,
            },
            select: {
              amount: true,
              iva: true,
              isr: true,
              clientId: true,
              client: {
                select: { id: true, name: true, color: true, icon: true },
              },
            },
          });

          const groups = new Map<
            string,
            {
              clientId: string | null;
              name: string;
              color: string | null;
              icon: string | null;
              rows: {
                amount: number;
                iva: number | null;
                isr: number | null;
              }[];
            }
          >();

          for (const income of incomes) {
            const key = income.clientId ?? SIN_CLIENTE;
            const group = groups.get(key) ?? {
              clientId: income.clientId,
              name: income.client?.name ?? "Sin cliente",
              color: income.client?.color ?? null,
              icon: income.client?.icon ?? null,
              rows: [],
            };
            group.rows.push(income);
            groups.set(key, group);
          }

          const totals = roundTotals(sumIncomeTotals(incomes));

          const clients = [...groups.values()]
            .map((group) => {
              const groupTotals = roundTotals(sumIncomeTotals(group.rows));
              return {
                clientId: group.clientId,
                name: group.name,
                color: group.color,
                icon: group.icon,
                count: group.rows.length,
                ...groupTotals,
                // El peso se calcula aquí para que ninguna pantalla lo vuelva a
                // dividir mal.
                share: totals.net ? (groupTotals.net / totals.net) * 100 : 0,
              };
            })
            .sort((a, b) => b.net - a.net);

          return {
            from,
            to,
            clients,
            totals: { ...totals, count: incomes.length },
          };
        },
      ),
    ),

  /**
   * Cuánto del saldo no es tuyo. NO es un cálculo fiscal y el resultado está
   * construido para que no se pueda confundir con uno: la reserva es una cota
   * superior del IVA, no incluye ISR por pagar, y viene con las salvedades
   * dentro del propio payload para que la pantalla no pueda omitirlas.
   */
  getTaxReserve: ledgerProcedure.input(periodInput).query(({ input, ctx }) =>
    respond(
      { ok: "Apartado de IVA", error: "No se pudo calcular el apartado" },
      async () => {
        const { workspaceId } = ctx.viewer;
        const { from, to } = await resolvePeriod(ctx.db, ctx.viewer, input);
        const cycleStartDay = await getCycleStartDay(ctx.db, workspaceId);
        const span = { gte: from, lt: to };

        const [incomes, expenses] = await Promise.all([
          ctx.db.income.findMany({
            where: { workspaceId, date: span },
            select: { amount: true, iva: true, isr: true },
          }),
          ctx.db.expense.findMany({
            where: { workspaceId, date: span },
            select: { iva: true },
          }),
        ]);

        const income = roundTotals(sumIncomeTotals(incomes));

        const expensesWithIva = expenses.filter((row) => row.iva !== null);
        const ivaAcreditableCapturado = roundToCents(
          expensesWithIva.reduce((sum, row) => sum + (row.iva ?? 0), 0),
        );

        // Sólo se resta el IVA efectivamente capturado. Como lo capturado nunca
        // puede ser más que lo real, la reserva sigue siendo una cota superior:
        // conforme se capture más IVA de gastos, sólo puede bajar.
        const reserve = Math.max(
          0,
          roundToCents(income.iva - ivaAcreditableCapturado),
        );

        const uninvoicedCount = incomes.filter(
          (row) => row.iva === null && row.isr === null,
        ).length;

        const disclaimers = [
          "Estimación interna para apartar dinero. No es un cálculo fiscal ni sustituye a tu contador.",
          "Es una cota superior del IVA: sólo descuenta el IVA de gastos que hayas capturado, así que conforme captures más, esta cifra baja.",
          "No incluye ISR por pagar. Tu obligación real es mayor que esta cifra.",
          "El ISR retenido ya te lo descontaron: es un pago provisional a cuenta, no forma parte de esta reserva.",
        ];

        if (cycleStartDay !== 1) {
          disclaimers.push(
            "Tu ciclo no empieza el día 1, así que no coincide con ningún periodo de declaración del SAT, que son meses de calendario.",
          );
        }

        if (uninvoicedCount > 0) {
          disclaimers.push(
            `${uninvoicedCount} ${uninvoicedCount === 1 ? "cobro no tiene" : "cobros no tienen"} IVA ni ISR capturados y no suman a esta reserva.`,
          );
        }

        return {
          from,
          to,
          income,
          ivaTrasladadoCobrado: income.iva,
          isrRetenido: income.isr,
          ivaAcreditableCapturado,
          reservaSugerida: reserve,
          coverage: {
            expensesInRange: expenses.length,
            expensesConIvaCapturado: expensesWithIva.length,
            cobrosSinImpuestos: uninvoicedCount,
          },
          /** Bandera explícita para que la UI y el chat no tengan que
           *  inferir el tono correcto a partir del nombre de los campos. */
          isFiscalCalculation: false as const,
          disclaimers,
        };
      },
    ),
  ),
});
