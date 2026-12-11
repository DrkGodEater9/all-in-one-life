// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import { DELETE, GET, POST } from "@/app/api/telegram/bot/route";
import { POST as LINK } from "@/app/api/telegram/bot/link/route";
import { POST as WEBHOOK } from "@/app/api/telegram/bot/[webhookId]/route";
import { encryptSecret, sha256 } from "@/lib/secret-box";
import { prismaMock } from "../../mocks/prisma";
import { signOut } from "../../mocks/session";
import { callRoute, del, makeRequest, post } from "../../helpers/route";

const tg = vi.hoisted(() => ({
  getMe: vi.fn(),
  setWebhook: vi.fn(),
  deleteWebhook: vi.fn(),
  sendMessage: vi.fn(),
  sendChatAction: vi.fn(),
}));
vi.mock("@/lib/telegram/client", async (orig) => ({
  ...(await orig<typeof import("@/lib/telegram/client")>()),
  ...tg,
}));

const TOKEN = "123456789:AAH4kZt0yZ_example_token_value_abcdefgh";
const USER = "00000000-0000-4000-8000-000000000001";

beforeEach(() => {
  process.env.SECRET_BOX_KEY = crypto.randomBytes(32).toString("base64");
  process.env.NEXT_PUBLIC_APP_URL = "https://app.test";
  tg.setWebhook.mockResolvedValue(undefined);
  tg.deleteWebhook.mockResolvedValue(undefined);
  tg.sendMessage.mockResolvedValue(undefined);
  tg.sendChatAction.mockResolvedValue(undefined);
});
afterEach(() => {
  delete process.env.SECRET_BOX_KEY;
  delete process.env.NEXT_PUBLIC_APP_URL;
});

const botRow = (over: Record<string, unknown> = {}) => ({
  id: 1,
  userId: USER,
  botTokenEnc: encryptSecret(TOKEN),
  botId: "123456789",
  botUsername: "mi_bot",
  webhookId: "hook",
  webhookSecretHash: sha256("sec"),
  chatId: null,
  linkCodeHash: null,
  linkCodeExpiresAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...over,
});

describe("conectar el bot", () => {
  it("valida con getMe, registra un webhook propio y guarda el token cifrado", async () => {
    tg.getMe.mockResolvedValue({ id: 123456789, username: "mi_bot", first_name: "Mi bot" });
    prismaMock.telegramBot.findUnique.mockResolvedValue(null);
    prismaMock.telegramBot.findFirst.mockResolvedValue(null);
    prismaMock.telegramBot.upsert.mockImplementation(async (a: { create: object }) => ({
      ...botRow(),
      ...a.create,
    }));

    const { status, body } = await post(POST, "/api/telegram/bot", { token: TOKEN });
    expect(status).toBe(200);
    expect(body).toEqual({ connected: true, username: "mi_bot", chatLinked: false, linkExpiresAt: null });
    expect(JSON.stringify(body)).not.toContain(TOKEN);

    const [url, secret, token] = tg.setWebhook.mock.calls[0];
    expect(url).toMatch(/^https:\/\/app\.test\/api\/telegram\/bot\/[\w-]{20,}$/);
    expect(token).toBe(TOKEN);
    const args = prismaMock.telegramBot.upsert.mock.calls[0][0];
    expect(args.where).toEqual({ userId: USER });
    expect(args.create.botTokenEnc).not.toContain(TOKEN);
    expect(args.create.webhookSecretHash).toBe(sha256(secret));
  });

  it("400 con un token mal formado o rechazado por Telegram", async () => {
    expect((await post(POST, "/api/telegram/bot", { token: "nope" })).status).toBe(400);
    const { TelegramApiError } = await import("@/lib/telegram/client");
    tg.getMe.mockRejectedValue(new TelegramApiError("getMe", 401, "Unauthorized"));
    expect((await post(POST, "/api/telegram/bot", { token: TOKEN })).status).toBe(400);
  });

  it("409 si el bot ya está conectado a otra cuenta", async () => {
    tg.getMe.mockResolvedValue({ id: 123456789, username: "mi_bot", first_name: "x" });
    prismaMock.telegramBot.findUnique.mockResolvedValue({ userId: "otro" });
    expect((await post(POST, "/api/telegram/bot", { token: TOKEN })).status).toBe(409);
    expect(tg.setWebhook).not.toHaveBeenCalled();
  });

  it("no se puede gestionar con un token de la API (solo sesión)", async () => {
    prismaMock.apiToken.findUnique.mockResolvedValue({ id: 1, userId: USER, scopes: [] });
    signOut();
    const req = makeRequest("/api/telegram/bot", {
      headers: { authorization: "Bearer pos_" + "a".repeat(40) },
    });
    expect((await callRoute(GET, req)).status).toBe(401);
  });

  it("desconectar borra el webhook y la fila", async () => {
    prismaMock.telegramBot.findFirst.mockResolvedValue(botRow());
    prismaMock.telegramBot.delete.mockResolvedValue(botRow());
    expect((await del(DELETE, "/api/telegram/bot")).status).toBe(200);
    expect(tg.deleteWebhook).toHaveBeenCalledWith(TOKEN);
    expect(prismaMock.telegramBot.delete).toHaveBeenCalledWith({ where: { id: 1 } });
  });
});

describe("vincular el chat", () => {
  it("genera un código de 10 min y guarda solo su hash", async () => {
    prismaMock.telegramBot.findFirst.mockResolvedValue(botRow());
    prismaMock.telegramBot.update.mockResolvedValue(botRow());
    const { status, body } = await post(LINK, "/api/telegram/bot/link", undefined);
    expect(status).toBe(200);
    expect(body.url).toBe(`https://t.me/mi_bot?start=${body.code}`);
    const data = prismaMock.telegramBot.update.mock.calls[0][0].data;
    expect(data.linkCodeHash).toBe(sha256(body.code));
    expect(data.linkCodeExpiresAt.getTime() - Date.now()).toBeGreaterThan(9 * 60 * 1000);
  });

  it("404 si no hay bot conectado", async () => {
    prismaMock.telegramBot.findFirst.mockResolvedValue(null);
    expect((await post(LINK, "/api/telegram/bot/link", undefined)).status).toBe(404);
  });
});

describe("webhook del bot", () => {
  const update = (chatId: number, text: string, type = "private") => ({
    update_id: 1,
    message: { message_id: 1, date: 0, chat: { id: chatId, type }, text },
  });
  const send = (body: unknown, secret = "sec") =>
    callRoute(
      WEBHOOK,
      makeRequest("/api/telegram/bot/hook", {
        method: "POST",
        body,
        headers: { "x-telegram-bot-api-secret-token": secret },
      }),
      { webhookId: "hook" }
    );

  it("401 con secreto incorrecto o webhook desconocido", async () => {
    prismaMock.telegramBot.findUnique.mockResolvedValue(botRow());
    expect((await send(update(42, "hola"), "mal")).status).toBe(401);
    prismaMock.telegramBot.findUnique.mockResolvedValue(null);
    expect((await send(update(42, "hola"))).status).toBe(401);
  });

  it("/start con código válido vincula el chat", async () => {
    prismaMock.telegramBot.findUnique.mockResolvedValue(
      botRow({ linkCodeHash: sha256("CODE123"), linkCodeExpiresAt: new Date(Date.now() + 60_000) })
    );
    prismaMock.telegramBot.update.mockResolvedValue(botRow());
    expect((await send(update(42, "/start CODE123"))).status).toBe(200);
    expect(prismaMock.telegramBot.update.mock.calls[0][0].data).toEqual({
      chatId: "42",
      linkCodeHash: null,
      linkCodeExpiresAt: null,
    });
    expect(tg.sendMessage).toHaveBeenCalledWith("42", expect.stringContaining("vinculado"), TOKEN);
  });

  it("no vincula con código vencido o equivocado", async () => {
    prismaMock.telegramBot.findUnique.mockResolvedValue(
      botRow({ linkCodeHash: sha256("CODE123"), linkCodeExpiresAt: new Date(Date.now() - 1000) })
    );
    await send(update(42, "/start CODE123"));
    await send(update(42, "/start OTRO"));
    expect(prismaMock.telegramBot.update).not.toHaveBeenCalled();
    expect(tg.sendMessage).toHaveBeenCalledWith("42", expect.stringContaining("inválido"), TOKEN);
  });

  it("ignora chats no vinculados y grupos", async () => {
    prismaMock.telegramBot.findUnique.mockResolvedValue(botRow({ chatId: "42" }));
    expect((await send(update(99, "hola"))).status).toBe(200);
    expect((await send(update(42, "hola", "group"))).status).toBe(200);
    expect(tg.sendMessage).not.toHaveBeenCalled();
  });

  it("responde al chat vinculado con el token de su bot", async () => {
    prismaMock.telegramBot.findUnique.mockResolvedValue(botRow({ chatId: "42" }));
    expect((await send(update(42, "tareas de hoy"))).status).toBe(200);
    expect(tg.sendMessage).toHaveBeenCalledWith("42", expect.any(String), TOKEN);
  });
});
