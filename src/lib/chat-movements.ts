import type { IncomeKind, PaymentMethod } from "@prisma/client";

import { civilToday } from "~/lib/civil-date";
import {
  getIncomeTotals,
  INCOME_KIND_LABELS,
  PAYMENT_METHOD_LABELS,
} from "~/lib/income";

/**
 * La forma con la que el asistente y sus tarjetas ven un movimiento: el día en
 * vez del instante, según el calendario del espacio.
 */

type CategoryLook = { id: string; name: string; icon: string; color: string };

export const toChatCategory = ({ id, name, icon, color }: CategoryLook) => ({
  id,
  name,
  icon,
  color,
});

export const toChatExpense = (
  expense: {
    id: string;
    amount: number;
    description: string | null;
    date: Date;
    image: string | null;
    category: CategoryLook;
  },
  timeZone: string | null,
) => ({
  id: expense.id,
  amount: expense.amount,
  description: expense.description,
  date: civilToday(timeZone, expense.date),
  image: expense.image,
  category: toChatCategory(expense.category),
});

export type ChatExpense = ReturnType<typeof toChatExpense>;

export const toChatIncome = (
  income: {
    id: string;
    amount: number;
    iva: number | null;
    isr: number | null;
    description: string | null;
    image: string | null;
    date: Date;
    kind: IncomeKind;
    project: string | null;
    paymentMethod: PaymentMethod | null;
    clientId: string | null;
    client: { name: string; icon: string; color: string } | null;
  },
  timeZone: string | null,
) => ({
  id: income.id,
  amount: income.amount,
  iva: income.iva,
  isr: income.isr,
  net: getIncomeTotals(income).net,
  description: income.description,
  image: income.image,
  date: civilToday(timeZone, income.date),
  kind: income.kind,
  // La etiqueta va resuelta para que el modelo no tenga que traducir el enum ni
  // se invente su propia versión en español.
  kindLabel: INCOME_KIND_LABELS[income.kind],
  project: income.project,
  paymentMethod: income.paymentMethod,
  paymentMethodLabel: income.paymentMethod
    ? PAYMENT_METHOD_LABELS[income.paymentMethod]
    : null,
  clientId: income.clientId,
  client: income.client && {
    name: income.client.name,
    icon: income.client.icon,
    color: income.client.color,
  },
});

export type ChatIncome = ReturnType<typeof toChatIncome>;
