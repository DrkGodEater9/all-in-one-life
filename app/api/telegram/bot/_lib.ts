import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import type { TelegramBot } from "@prisma/client";

/** Vigencia del código para vincular el chat. */
export const LINK_CODE_TTL_MS = 10 * 60 * 1000;

/** Valor aleatorio apto para URL (y para el parámetro /start de Telegram). */
export const randomToken = (bytes: number) => crypto.randomBytes(bytes).toString("base64url");

/**
 * URL pública de la app para registrar el webhook. Telegram exige https, así
 * que se usa `NEXT_PUBLIC_APP_URL` si lo es y si no el origen de la petición.
 */
export function appBaseUrl(req: NextRequest): string {
  const env = process.env.NEXT_PUBLIC_APP_URL;
  const base = env?.startsWith("https://") ? env : new URL(req.url).origin;
  return base.replace(/\/+$/, "");
}

export interface BotStatus {
  connected: boolean;
  username?: string;
  chatLinked?: boolean;
  linkExpiresAt?: string | null;
}

/** Lo que ve el navegador: nunca el token ni los hashes. */
export function toBotStatus(row: TelegramBot | null): BotStatus {
  if (!row) return { connected: false };
  const pending = row.linkCodeExpiresAt && row.linkCodeExpiresAt.getTime() > Date.now();
  return {
    connected: true,
    username: row.botUsername,
    chatLinked: Boolean(row.chatId),
    linkExpiresAt: pending ? row.linkCodeExpiresAt!.toISOString() : null,
  };
}
