import { withRoute } from "@/lib/auth";
import { ok, unauthorized } from "@/lib/http";
import { prismaAdmin } from "@/lib/db";
import { runAgent } from "@/lib/agent";
import { getLlmProviderForUser } from "@/lib/agent/llm";
import { LlmApiError } from "@/lib/agent/openai-compatible";
import { decryptSecret, matchesHash } from "@/lib/secret-box";
import { sendChatAction, sendMessage } from "@/lib/telegram/client";
import { runAsUser } from "@/lib/user-context";
import type { TelegramUpdate } from "@/lib/telegram/types";

export const maxDuration = 60;

const START = /^\/start(?:@\w+)?(?:\s+(\S+))?\s*$/;

/**
 * POST /api/telegram/bot/[webhookId] — Telegram entrega aquí los mensajes del
 * bot propio de un usuario.
 *
 * Sin sesión: el bot se identifica por la parte aleatoria de la URL y se
 * autentica con su secret_token (header), comparado contra el hash guardado.
 * Solo se atienden chats privados y, de ellos, solo el chat vinculado; el
 * único mensaje que acepta un chat sin vincular es `/start <código>`.
 *
 * Tras autenticar siempre responde 200: con un error Telegram reintentaría el
 * mismo update una y otra vez.
 */
/** Mensaje para el usuario según qué falló (sin detalles internos). */
function errorReply(error: unknown): string {
  if (error instanceof LlmApiError) {
    if (error.status === 401 || error.status === 403) {
      return "Tu proveedor de IA rechazó la API key. Revísala en Configuración > Modelo de IA.";
    }
    if (error.status === 429) return "Tu proveedor de IA dice que llegaste al límite o no tienes saldo. Intenta más tarde.";
    if (error.status === 404) return "Tu proveedor de IA no encuentra ese modelo. Cámbialo en Configuración > Modelo de IA.";
  }
  return "Ocurrió un error procesando tu mensaje.";
}

export const POST = withRoute<{ webhookId: string }>(async ({ req, params }) => {
  const bot = await prismaAdmin.telegramBot.findUnique({ where: { webhookId: params.webhookId } });
  if (!bot || !matchesHash(req.headers.get("x-telegram-bot-api-secret-token"), bot.webhookSecretHash)) {
    throw unauthorized("No autorizado");
  }

  const update = (await req.json().catch(() => null)) as TelegramUpdate | null;
  const message = update?.message;
  if (!message?.text || message.chat.type !== "private") return ok({ ok: true });

  const chatId = String(message.chat.id);
  const text = message.text.trim();
  const token = decryptSecret(bot.botTokenEnc);
  const reply = (body: string) => sendMessage(chatId, body, token).catch(() => undefined);

  try {
    const start = START.exec(text);
    if (start) {
      const code = start[1];
      const valid =
        bot.linkCodeExpiresAt &&
        bot.linkCodeExpiresAt.getTime() > Date.now() &&
        matchesHash(code, bot.linkCodeHash);
      if (valid) {
        await prismaAdmin.telegramBot.update({
          where: { id: bot.id },
          data: { chatId, linkCodeHash: null, linkCodeExpiresAt: null },
        });
        await reply("Listo: este chat quedó vinculado a tu cuenta de Personal OS. Escríbeme lo que necesites.");
      } else if (bot.chatId === chatId) {
        await reply("Este chat ya está vinculado. Escríbeme lo que necesites.");
      } else {
        await reply("Código inválido o vencido. Genera uno nuevo en Configuración > Bot de Telegram.");
      }
      return ok({ ok: true });
    }

    // Cualquier otro chat se ignora en silencio.
    if (bot.chatId !== chatId) return ok({ ok: true });

    await sendChatAction(chatId, token).catch(() => undefined);
    const provider = await getLlmProviderForUser(bot.userId);
    const answer = await runAsUser(bot.userId, () => runAgent(text, provider));
    await sendMessage(chatId, answer, token);
  } catch (error) {
    console.error("[telegram-bot] error procesando update:", error);
    await reply(errorReply(error));
  }

  return ok({ ok: true });
});
