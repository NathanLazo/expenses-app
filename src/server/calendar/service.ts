import "server-only";

import type { Prisma, PrismaClient } from "@prisma/client";

import { utcToCivil } from "~/lib/civil-date";
import { DEFAULT_CURRENCY, formatCurrency } from "~/lib/format";
import { appUrl } from "~/server/app-url";
import { decryptToken, encryptToken } from "./crypto";
import { buildReminderEvent, calendarEventId } from "./event";
import {
  CalendarAccessRevokedError,
  type CalendarClient,
  calendarClient,
  getAccessToken,
  isCalendarConfigured,
  revokeToken,
} from "./google";

const CALENDAR_NAME = "Suscripciones · Zen Expenses";

export async function getCalendarStatus(db: PrismaClient, userId: string) {
  const connection = await db.calendarConnection.findUnique({
    where: { userId },
    select: { googleEmail: true, needsReconnect: true, timeZone: true },
  });

  return {
    isConfigured: isCalendarConfigured,
    connection,
  };
}

export type CalendarStatus = Awaited<ReturnType<typeof getCalendarStatus>>;

export async function saveConnection(
  db: PrismaClient,
  input: {
    userId: string;
    googleEmail: string;
    refreshToken: string;
    timeZone: string;
  },
) {
  const { userId, googleEmail, timeZone } = input;
  const refreshToken = encryptToken(input.refreshToken, userId);

  const previous = await db.calendarConnection.findUnique({
    where: { userId },
  });
  const isSameAccount = previous?.googleEmail === googleEmail;

  await db.calendarConnection.upsert({
    where: { userId },
    create: { userId, googleEmail, refreshToken, timeZone },
    update: {
      googleEmail,
      refreshToken,
      timeZone,
      needsReconnect: false,
      // Con otra cuenta de Google el calendario anterior no existe.
      calendarId: isSameAccount ? previous.calendarId : null,
    },
  });

  /** La cuenta que se dejó de usar, para soltarla. */
  return isSameAccount ? null : previous;
}

/** Sesión de trabajo con el calendario de una persona, o `null` si no lo tiene
 *  conectado. Renueva el acceso una vez y sirve para varias operaciones. */
async function openCalendar(db: PrismaClient, userId: string) {
  const connection = await db.calendarConnection.findUnique({
    where: { userId },
  });
  if (!connection || connection.needsReconnect) return null;

  try {
    const accessToken = await getAccessToken(
      decryptToken(connection.refreshToken, userId),
    );
    return { client: calendarClient(accessToken), connection };
  } catch (error) {
    if (error instanceof CalendarAccessRevokedError) {
      await db.calendarConnection.update({
        where: { userId },
        data: { needsReconnect: true },
      });
      return null;
    }
    throw error;
  }
}

const reminderSelect = {
  id: true,
  userId: true,
  daysBefore: true,
  byEmail: true,
  recurring: {
    select: {
      name: true,
      amount: true,
      notes: true,
      unit: true,
      every: true,
      anchorOn: true,
      nextOn: true,
      status: true,
      category: { select: { name: true } },
      workspace: { select: { settings: { select: { currency: true } } } },
    },
  },
} satisfies Prisma.RecurringReminderSelect;

type ReminderRow = Prisma.RecurringReminderGetPayload<{
  select: typeof reminderSelect;
}>;

type Connection = {
  userId: string;
  calendarId: string | null;
  timeZone: string;
};

/**
 * Crea el calendario de la app la primera vez, o de nuevo si la persona lo
 * borró desde Google. Dos sincronizaciones a la vez podrían crear dos: sólo se
 * queda la que alcance a guardarse, y la otra borra el suyo.
 */
async function createCalendar(
  db: PrismaClient,
  client: CalendarClient,
  connection: Connection,
) {
  const { userId, timeZone } = connection;
  const calendarId = await client.createCalendar({
    summary: CALENDAR_NAME,
    timeZone,
  });

  const { count } = await db.calendarConnection.updateMany({
    where: { userId, calendarId: connection.calendarId },
    data: { calendarId },
  });
  if (count > 0) {
    connection.calendarId = calendarId;
    return calendarId;
  }

  await client.deleteCalendar(calendarId);
  const current = await db.calendarConnection.findUniqueOrThrow({
    where: { userId },
    select: { calendarId: true },
  });
  if (!current.calendarId) throw new Error("La conexión no tiene calendario");
  connection.calendarId = current.calendarId;
  return current.calendarId;
}

async function pushReminder(
  db: PrismaClient,
  client: CalendarClient,
  connection: Connection,
  reminder: ReminderRow,
) {
  const { recurring } = reminder;
  const eventId = calendarEventId(reminder.id);

  if (recurring.status !== "ACTIVE") {
    if (connection.calendarId) {
      await client.deleteEvent(connection.calendarId, eventId);
    }
    return;
  }

  const event = buildReminderEvent({
    name: recurring.name,
    amountLabel: formatCurrency(
      recurring.amount.toNumber(),
      recurring.workspace.settings?.currency ?? DEFAULT_CURRENCY,
    ),
    categoryName: recurring.category.name,
    notes: recurring.notes,
    rule: {
      unit: recurring.unit,
      every: recurring.every,
      anchorOn: utcToCivil(recurring.anchorOn),
    },
    nextOn: utcToCivil(recurring.nextOn),
    daysBefore: reminder.daysBefore,
    byEmail: reminder.byEmail,
    timeZone: connection.timeZone,
    appUrl: appUrl("/subscriptions"),
  });

  if (
    connection.calendarId &&
    (await client.putEvent(connection.calendarId, eventId, event))
  ) {
    return;
  }

  const calendarId = await createCalendar(db, client, connection);
  if (!(await client.putEvent(calendarId, eventId, event))) {
    throw new Error("El calendario recién creado no aparece");
  }
}

/**
 * Lleva a Google los recordatorios que cumplan el filtro. Nunca lanza: cada uno
 * queda marcado como sincronizado o fallido, y la pantalla ofrece reintentar.
 */
export async function syncReminders(
  db: PrismaClient,
  where: Prisma.RecurringReminderWhereInput,
) {
  if (!isCalendarConfigured) return;

  const reminders = await db.recurringReminder.findMany({
    where,
    select: reminderSelect,
    orderBy: { userId: "asc" },
  });

  const byUser = new Map<string, ReminderRow[]>();
  for (const reminder of reminders) {
    byUser.set(reminder.userId, [
      ...(byUser.get(reminder.userId) ?? []),
      reminder,
    ]);
  }

  for (const [userId, rows] of byUser) {
    const mark = (id: string, syncStatus: "SYNCED" | "FAILED") =>
      db.recurringReminder.updateMany({ where: { id }, data: { syncStatus } });

    let calendar: Awaited<ReturnType<typeof openCalendar>>;
    try {
      calendar = await openCalendar(db, userId);
    } catch (error) {
      console.error("[calendar] no se pudo abrir el calendario", error);
      await Promise.all(rows.map((row) => mark(row.id, "FAILED")));
      continue;
    }
    // Sin conexión se quedan como pendientes: al conectar se mandan todos.
    if (!calendar) continue;

    // De uno en uno: el primero puede crear el calendario que usan los demás.
    for (const row of rows) {
      try {
        await pushReminder(db, calendar.client, calendar.connection, row);
        await mark(row.id, "SYNCED");
      } catch (error) {
        console.error("[calendar] no se pudo sincronizar", row.id, error);
        await mark(row.id, "FAILED");
      }
    }
  }
}

/** Quita eventos cuyos recordatorios ya se borraron de la base. */
export async function removeReminderEvents(
  db: PrismaClient,
  reminders: readonly { id: string; userId: string }[],
) {
  if (!isCalendarConfigured) return;

  for (const userId of new Set(reminders.map((item) => item.userId))) {
    try {
      const calendar = await openCalendar(db, userId);
      const calendarId = calendar?.connection.calendarId;
      if (!calendar || !calendarId) continue;

      for (const reminder of reminders) {
        if (reminder.userId !== userId) continue;
        await calendar.client.deleteEvent(
          calendarId,
          calendarEventId(reminder.id),
        );
      }
    } catch (error) {
      console.error("[calendar] no se pudieron quitar eventos", error);
    }
  }
}

/**
 * Borra el calendario que creó la app en una cuenta de Google y le devuelve el
 * permiso. Nunca lanza: soltar una cuenta tiene que funcionar aunque Google no
 * responda.
 */
export async function releaseAccount({
  userId,
  refreshToken,
  calendarId,
}: {
  userId: string;
  refreshToken: string;
  calendarId: string | null;
}) {
  try {
    const token = decryptToken(refreshToken, userId);
    if (calendarId) {
      try {
        const client = calendarClient(await getAccessToken(token));
        await client.deleteCalendar(calendarId);
      } catch (error) {
        console.error("[calendar] no se pudo borrar el calendario", error);
      }
    }
    await revokeToken(token);
  } catch (error) {
    console.error("[calendar] no se pudo soltar la cuenta", error);
  }
}

/**
 * Olvida la conexión. Las preferencias de recordatorio se conservan por si se
 * vuelve a conectar.
 */
export async function disconnectCalendar(db: PrismaClient, userId: string) {
  const connection = await db.calendarConnection.findUnique({
    where: { userId },
  });
  if (!connection) return;

  await db.$transaction([
    db.calendarConnection.deleteMany({ where: { userId } }),
    db.recurringReminder.updateMany({
      where: { userId },
      data: { syncStatus: "PENDING" },
    }),
  ]);
  await releaseAccount(connection);
}
