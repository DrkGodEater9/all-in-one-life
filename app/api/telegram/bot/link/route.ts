import { withAuth } from "@/lib/auth";
import { notFound, ok } from "@/lib/http";
import { prisma } from "@/lib/db";
import { sha256 } from "@/lib/secret-box";
import { LINK_CODE_TTL_MS, randomToken, toBotStatus } from "../_lib";

async function requireBot() {
  const row = await prisma.telegramBot.findFirst();
  if (!row) throw notFound("Primero conecta tu bot");
  return row;
}

/**
 * POST /api/telegram/bot/link — genera un código de un solo uso (10 min) y el
 * enlace t.me/<bot>?start=<código>. Abrirlo vincula ese chat a la cuenta.
 * Solo se guarda el hash del código.
 */
export const POST = withAuth(
  async () => {
    const row = await requireBot();
    const code = randomToken(9);
    const expiresAt = new Date(Date.now() + LINK_CODE_TTL_MS);
    await prisma.telegramBot.update({
      where: { id: row.id },
      data: { linkCodeHash: sha256(code), linkCodeExpiresAt: expiresAt },
    });
    return ok({
      code,
      url: `https://t.me/${row.botUsername}?start=${code}`,
      expiresAt: expiresAt.toISOString(),
    });
  },
  { sessionOnly: true }
);

/** DELETE /api/telegram/bot/link — desvincula el chat (el bot deja de responder). */
export const DELETE = withAuth(
  async () => {
    const row = await requireBot();
    const updated = await prisma.telegramBot.update({
      where: { id: row.id },
      data: { chatId: null, linkCodeHash: null, linkCodeExpiresAt: null },
    });
    return ok(toBotStatus(updated));
  },
  { sessionOnly: true }
);
