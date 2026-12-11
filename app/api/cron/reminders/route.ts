import { assertCronSecret, withRoute } from "@/lib/auth";
import { ok } from "@/lib/http";
import { prismaAdmin as prisma } from "@/lib/db";
import { formatTime } from "@/lib/utils";
import { isTelegramConfigured, sendMessage } from "@/lib/telegram/client";
import { decryptSecret } from "@/lib/secret-box";
import { addUtcDays, reminderTriggerAt, toDateKeyUTC } from "../../calendar/_lib";

/** Cuántos recordatorios pendientes se revisan por ejecución. */
const BATCH_SIZE = 500;

export interface ReminderNotification {
  reminderId: number;
  eventId: number;
  triggerAt: string;
  message: string;
}

/**
 * Envía el aviso por Telegram. Primero al bot propio del usuario (tabla
 * TelegramBot, con chat vinculado); si no tiene, al bot global de las
 * variables de entorno, que solo atiende a `TELEGRAM_USER_ID`. Sin ninguno
 * no hace nada y el recordatorio solo se marca como enviado.
 */
async function dispatchNotification(
  notification: ReminderNotification,
  ownerId: string
): Promise<void> {
  const bot = await prisma.telegramBot.findUnique({ where: { userId: ownerId } });
  if (bot?.chatId) {
    await sendMessage(bot.chatId, notification.message, decryptSecret(bot.botTokenEnc));
    return;
  }
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!isTelegramConfigured() || !chatId || ownerId !== process.env.TELEGRAM_USER_ID) return;
  await sendMessage(chatId, notification.message);
}

/** Texto del aviso: título, hora, lugar y link si tiene. */
function buildMessage(event: {
  title: string;
  date: Date;
  time: Date;
  location: string | null;
  meetingLink: string | null;
}): string {
  const parts = [
    `⏰ ${event.title}`,
    `${toDateKeyUTC(event.date)} a las ${formatTime(event.time)}`,
  ];
  if (event.location) parts.push(`📍 ${event.location}`);
  if (event.meetingLink) parts.push(`🔗 ${event.meetingLink}`);
  return parts.join("\n");
}

/**
 * GET /api/cron/reminders — Vercel Cron.
 *
 * El spec pide una ejecución cada 10 minutos, pero el plan Hobby de Vercel
 * limita los cron jobs a una ejecución diaria. `vercel.json` corre esto a las
 * 11:00 UTC (~6am Bogotá). Efecto real: un recordatorio con `remindTime`
 * posterior a esa hora se marca `isSent` con hasta ~24h de retraso, no en el
 * momento exacto — es la limitación del plan, no un bug. Con Pro, volver al
 * schedule de cada 10 minutos en `vercel.json` sin tocar esta ruta.
 *
 * 1. Busca recordatorios `isSent: false` cuyo momento de disparo
 *    (fecha del evento − `daysBefore`, a la hora `remindTime`) ya pasó.
 * 2. Prepara el mensaje de cada uno.
 * 3. Lo manda por Telegram si está configurado (ver `dispatchNotification`).
 * 4. Marca `isSent: true`.
 * 5. Devuelve el resumen de lo procesado.
 *
 * Nota: `@db.Date` y `@db.Time` se guardan en UTC, así que el disparo se
 * calcula en UTC. El filtro fino se hace en memoria porque el momento de
 * disparo depende de dos columnas distintas y no es expresable en el `where`.
 */
export const GET = withRoute(async ({ req }) => {
  assertCronSecret(req);

  const now = new Date();

  const pending = await prisma.calendarReminder.findMany({
    where: {
      isSent: false,
      // Cota amplia: nada que dispare ya puede tener el evento en el futuro
      // más allá del mayor `daysBefore` admitido (365).
      event: { date: { lte: addUtcDays(now, 365) } },
    },
    include: { event: true },
    orderBy: [{ id: "asc" }],
    take: BATCH_SIZE,
  });

  const due = pending.filter(
    (r) => reminderTriggerAt(r.event.date, r.remindTime, r.daysBefore).getTime() <= now.getTime()
  );

  // Este cron corre sin sesión y recorre a todos los usuarios: usa el cliente
  // sin filtro (prismaAdmin) a propósito.
  const notifications: (ReminderNotification & { userId: string })[] = due.map((r) => ({
    userId: r.event.userId,
    reminderId: r.id,
    eventId: r.eventId,
    triggerAt: reminderTriggerAt(r.event.date, r.remindTime, r.daysBefore).toISOString(),
    message: buildMessage(r.event),
  }));

  for (const notification of notifications) {
    await dispatchNotification(notification, notification.userId);
  }

  if (due.length > 0) {
    await prisma.calendarReminder.updateMany({
      where: { id: { in: due.map((r) => r.id) } },
      data: { isSent: true },
    });
  }

  return ok({
    checked: pending.length,
    processed: due.length,
    ranAt: now.toISOString(),
    notifications: notifications.map(({ userId: _userId, ...n }) => n),
  });
});
