import { z } from "zod";
import { withAuth } from "@/lib/auth";
import { ApiError, badRequest, ok } from "@/lib/http";
import { prisma, prismaAdmin } from "@/lib/db";
import { requireUserId } from "@/lib/user-context";
import { decryptSecret, encryptSecret, sha256 } from "@/lib/secret-box";
import {
  BOT_TOKEN_PATTERN,
  TelegramApiError,
  deleteWebhook,
  getMe,
  setWebhook,
} from "@/lib/telegram/client";
import { appBaseUrl, randomToken, toBotStatus } from "./_lib";

// Gestión del bot: solo con sesión de navegador (`sessionOnly`). Un token de la
// API no puede conectar, cambiar ni ver el bot.

const connectSchema = z.object({
  token: z.string().trim().regex(BOT_TOKEN_PATTERN, "Ese no parece un token de @BotFather"),
});

/** GET /api/telegram/bot — estado del bot del usuario (sin el token). */
export const GET = withAuth(
  async () => ok(toBotStatus(await prisma.telegramBot.findFirst())),
  { sessionOnly: true }
);

/**
 * POST /api/telegram/bot — conecta (o reemplaza) el bot del usuario.
 * Valida el token con getMe, registra un webhook con URL y secreto propios y
 * guarda el token cifrado. Si es otro bot, el chat vinculado se reinicia.
 */
export const POST = withAuth(
  async ({ req }) => {
    const { token } = connectSchema.parse(await req.json());
    const userId = requireUserId();

    let me: Awaited<ReturnType<typeof getMe>>;
    try {
      me = await getMe(token);
    } catch (error) {
      if (error instanceof TelegramApiError) {
        throw badRequest("Telegram rechazó el token: cópialo de nuevo desde @BotFather");
      }
      throw error;
    }
    const botId = String(me.id);

    // Un bot solo puede estar conectado a una cuenta.
    const owner = await prismaAdmin.telegramBot.findUnique({ where: { botId }, select: { userId: true } });
    if (owner && owner.userId !== userId) {
      throw new ApiError(409, "Ese bot ya está conectado a otra cuenta");
    }

    const base = appBaseUrl(req);
    if (!base.startsWith("https://")) {
      throw badRequest("Telegram solo entrega mensajes a una URL https: conéctalo desde la app desplegada");
    }

    const previous = await prisma.telegramBot.findFirst();
    const webhookId = randomToken(18);
    const secret = randomToken(32);
    await setWebhook(`${base}/api/telegram/bot/${webhookId}`, secret, token);

    const sameBot = previous?.botId === botId;
    if (previous && !sameBot) {
      await deleteWebhook(decryptSecret(previous.botTokenEnc)).catch(() => undefined);
    }

    const data = {
      botTokenEnc: encryptSecret(token),
      botId,
      botUsername: me.username,
      webhookId,
      webhookSecretHash: sha256(secret),
      ...(sameBot ? {} : { chatId: null, linkCodeHash: null, linkCodeExpiresAt: null }),
    };
    const row = await prisma.telegramBot.upsert({
      where: { userId },
      create: data,
      update: data,
    });
    return ok(toBotStatus(row));
  },
  { sessionOnly: true }
);

/** DELETE /api/telegram/bot — quita el webhook y borra el bot de la cuenta. */
export const DELETE = withAuth(
  async () => {
    const row = await prisma.telegramBot.findFirst();
    if (row) {
      await deleteWebhook(decryptSecret(row.botTokenEnc)).catch(() => undefined);
      await prisma.telegramBot.delete({ where: { id: row.id } });
    }
    return ok({ success: true });
  },
  { sessionOnly: true }
);
