// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  LlmApiError,
  createOpenAiCompatibleProvider,
  verifyApiKey,
} from "@/lib/agent/openai-compatible";
import type { AgentTool } from "@/lib/agent/types";

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);
afterEach(() => fetchMock.mockReset());

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const tool: AgentTool = {
  name: "list_tasks",
  description: "Lista tareas.",
  schema: z.object({ status: z.string().optional() }),
  mutates: false,
  run: async () => [],
};

describe("proveedor compatible con OpenAI", () => {
  const provider = createOpenAiCompatibleProvider({ baseUrl: "https://llm.test/v1", apiKey: "sk-1", model: "m" });

  it("envía system, historial y herramientas en el formato de /chat/completions", async () => {
    fetchMock.mockResolvedValue(json({ choices: [{ message: { content: "hola" } }] }));
    const res = await provider.complete({
      system: "eres un asistente",
      messages: [
        { role: "user", content: "tareas?" },
        { role: "assistant", content: "", toolCalls: [{ id: "c1", name: "list_tasks", args: { status: "pending" } }] },
        { role: "tool", content: "[]", toolCallId: "c1" },
      ],
      tools: [tool],
    });
    expect(res).toEqual({ text: "hola", toolCalls: undefined });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://llm.test/v1/chat/completions");
    expect(init.headers.authorization).toBe("Bearer sk-1");
    const body = JSON.parse(init.body);
    expect(body.model).toBe("m");
    expect(body.messages[0]).toEqual({ role: "system", content: "eres un asistente" });
    expect(body.messages[2].tool_calls[0]).toEqual({
      id: "c1",
      type: "function",
      function: { name: "list_tasks", arguments: JSON.stringify({ status: "pending" }) },
    });
    expect(body.messages[3]).toEqual({ role: "tool", content: "[]", tool_call_id: "c1" });
    expect(body.tools[0].function.name).toBe("list_tasks");
    expect(body.tools[0].function.parameters.type).toBe("object");
  });

  it("devuelve las herramientas que pide el modelo, con los argumentos parseados", async () => {
    fetchMock.mockResolvedValue(
      json({
        choices: [
          {
            message: {
              content: null,
              tool_calls: [
                { id: "a", type: "function", function: { name: "list_tasks", arguments: '{"status":"done"}' } },
                { id: "b", type: "function", function: { name: "list_tasks", arguments: "{roto" } },
              ],
            },
          },
        ],
      })
    );
    const res = await provider.complete({ system: "s", messages: [{ role: "user", content: "x" }], tools: [tool] });
    expect(res.toolCalls).toEqual([
      { id: "a", name: "list_tasks", args: { status: "done" } },
      { id: "b", name: "list_tasks", args: {} },
    ]);
  });

  it("lanza LlmApiError con el status del proveedor", async () => {
    fetchMock.mockResolvedValue(json({ error: { message: "Invalid API key" } }, 401));
    await expect(
      provider.complete({ system: "s", messages: [{ role: "user", content: "x" }], tools: [] })
    ).rejects.toMatchObject({ name: "LlmApiError", status: 401 });
  });
});

describe("verifyApiKey", () => {
  it("consulta /models, o /key en OpenRouter", async () => {
    fetchMock.mockResolvedValue(json({ data: [] }));
    await verifyApiKey("https://api.groq.com/openai/v1", "k");
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.groq.com/openai/v1/models");
    await verifyApiKey("https://openrouter.ai/api/v1", "k");
    expect(fetchMock.mock.calls[1][0]).toBe("https://openrouter.ai/api/v1/key");
  });

  it("falla si el proveedor rechaza la key", async () => {
    fetchMock.mockResolvedValue(json({ error: { message: "nope" } }, 403));
    await expect(verifyApiKey("https://api.openai.com/v1", "k")).rejects.toBeInstanceOf(LlmApiError);
  });
});
