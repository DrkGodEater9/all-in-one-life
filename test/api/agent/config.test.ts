// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import { DELETE, GET, PUT } from "@/app/api/agent/config/route";
import { decryptSecret, encryptSecret } from "@/lib/secret-box";
import { prismaMock } from "../../mocks/prisma";
import { callRoute, del, get, makeRequest, put } from "../../helpers/route";
import { signOut } from "../../mocks/session";

const llm = vi.hoisted(() => ({ verifyApiKey: vi.fn() }));
vi.mock("@/lib/agent/openai-compatible", async (orig) => ({
  ...(await orig<typeof import("@/lib/agent/openai-compatible")>()),
  verifyApiKey: llm.verifyApiKey,
}));

const KEY = "sk-test-1234567890abcd";
const USER = "00000000-0000-4000-8000-000000000001";

const row = (over: Record<string, unknown> = {}) => ({
  id: 1,
  userId: USER,
  provider: "groq",
  model: "llama-3.3-70b-versatile",
  apiKeyEnc: encryptSecret(KEY),
  keyHint: "abcd",
  createdAt: new Date(),
  updatedAt: new Date(),
  ...over,
});

beforeEach(() => {
  process.env.SECRET_BOX_KEY = crypto.randomBytes(32).toString("base64");
  llm.verifyApiKey.mockResolvedValue(undefined);
});
afterEach(() => {
  delete process.env.SECRET_BOX_KEY;
});

describe("GET /api/agent/config", () => {
  it("nunca devuelve la key, solo los últimos 4", async () => {
    prismaMock.agentConfig.findFirst.mockResolvedValue(row());
    const { status, body } = await get(GET, "/api/agent/config");
    expect(status).toBe(200);
    expect(body).toMatchObject({ configured: true, provider: "groq", keyHint: "abcd" });
    expect(JSON.stringify(body)).not.toContain(KEY);
    expect(JSON.stringify(body)).not.toContain("apiKeyEnc");
  });

  it("no se puede leer con un token de la API", async () => {
    signOut();
    prismaMock.apiToken.findUnique.mockResolvedValue({ id: 1, userId: USER, scopes: [] });
    const req = makeRequest("/api/agent/config", { headers: { authorization: "Bearer pos_" + "a".repeat(40) } });
    expect((await callRoute(GET, req)).status).toBe(401);
  });
});

describe("PUT /api/agent/config", () => {
  it("comprueba la key con el proveedor y la guarda cifrada", async () => {
    prismaMock.agentConfig.findFirst.mockResolvedValue(null);
    prismaMock.agentConfig.upsert.mockImplementation(async (a: { create: object }) => ({ ...row(), ...a.create }));
    const { status, body } = await put(PUT, "/api/agent/config", {
      provider: "groq",
      model: "llama-3.3-70b-versatile",
      apiKey: KEY,
    });
    expect(status).toBe(200);
    expect(body.keyHint).toBe("abcd");
    expect(llm.verifyApiKey).toHaveBeenCalledWith("https://api.groq.com/openai/v1", KEY);
    const saved = prismaMock.agentConfig.upsert.mock.calls[0][0].create;
    expect(saved.apiKeyEnc).not.toContain(KEY);
    expect(decryptSecret(saved.apiKeyEnc)).toBe(KEY);
  });

  it("permite cambiar solo el modelo sin volver a pegar la key", async () => {
    prismaMock.agentConfig.findFirst.mockResolvedValue(row());
    prismaMock.agentConfig.update.mockResolvedValue(row({ model: "otro" }));
    const { status } = await put(PUT, "/api/agent/config", { provider: "groq", model: "otro" });
    expect(status).toBe(200);
    expect(llm.verifyApiKey).not.toHaveBeenCalled();
    expect(prismaMock.agentConfig.update.mock.calls[0][0].data).toEqual({ provider: "groq", model: "otro" });
  });

  it("exige key al cambiar de proveedor o si no hay ninguna", async () => {
    prismaMock.agentConfig.findFirst.mockResolvedValue(row());
    expect((await put(PUT, "/api/agent/config", { provider: "openai", model: "x" })).status).toBe(400);
    prismaMock.agentConfig.findFirst.mockResolvedValue(null);
    expect((await put(PUT, "/api/agent/config", { provider: "groq", model: "x" })).status).toBe(400);
  });

  it("400 si el proveedor rechaza la key; rechaza proveedores desconocidos", async () => {
    const { LlmApiError } = await import("@/lib/agent/openai-compatible");
    llm.verifyApiKey.mockRejectedValue(new LlmApiError(401, "bad"));
    prismaMock.agentConfig.findFirst.mockResolvedValue(null);
    expect((await put(PUT, "/api/agent/config", { provider: "groq", model: "x", apiKey: KEY })).status).toBe(400);
    expect((await put(PUT, "/api/agent/config", { provider: "magia", model: "x", apiKey: KEY })).status).toBe(400);
    expect(prismaMock.agentConfig.upsert).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/agent/config", () => {
  it("borra la configuración del usuario", async () => {
    prismaMock.agentConfig.deleteMany.mockResolvedValue({ count: 1 });
    expect((await del(DELETE, "/api/agent/config")).status).toBe(200);
    expect(prismaMock.agentConfig.deleteMany).toHaveBeenCalled();
  });
});
