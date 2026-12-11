import { toJsonSchema } from "@/lib/zod-json-schema";
import type { ChatMessage, LlmProvider, LlmResponse, ToolCall } from "./types";

/** Tiempo máximo por llamada al modelo (el webhook tiene 60 s en total). */
const TIMEOUT_MS = 45_000;

/** Error del proveedor; `status` 401/403 = API key inválida. */
export class LlmApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = "LlmApiError";
  }
}

interface WireToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

interface WireMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: WireToolCall[];
  tool_call_id?: string;
}

function toWire(system: string, messages: ChatMessage[]): WireMessage[] {
  return [
    { role: "system", content: system },
    ...messages.map((m): WireMessage => {
      if (m.role === "tool") return { role: "tool", content: m.content, tool_call_id: m.toolCallId };
      if (m.role === "assistant" && m.toolCalls?.length) {
        return {
          role: "assistant",
          content: m.content || null,
          tool_calls: m.toolCalls.map((c) => ({
            id: c.id,
            type: "function",
            function: { name: c.name, arguments: JSON.stringify(c.args ?? {}) },
          })),
        };
      }
      return { role: m.role, content: m.content };
    }),
  ];
}

function parseArgs(raw: string): unknown {
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    // El modelo mandó JSON roto: la validación de la herramienta lo rechazará.
    return {};
  }
}

async function request<T>(url: string, apiKey: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json", ...init.headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const json = (await res.json().catch(() => null)) as (T & { error?: { message?: string } }) | null;
  if (!res.ok) {
    const detail = json?.error?.message ?? `HTTP ${res.status}`;
    throw new LlmApiError(res.status, detail);
  }
  return json as T;
}

/**
 * Cliente para cualquier API de chat compatible con OpenAI. Traduce los
 * mensajes y herramientas del agente al formato de `/chat/completions` y la
 * respuesta de vuelta a `LlmResponse`.
 */
export function createOpenAiCompatibleProvider(cfg: {
  baseUrl: string;
  apiKey: string;
  model: string;
}): LlmProvider {
  return {
    async complete({ system, messages, tools }): Promise<LlmResponse> {
      const data = await request<{
        choices?: { message?: { content?: string | null; tool_calls?: WireToolCall[] } }[];
      }>(`${cfg.baseUrl}/chat/completions`, cfg.apiKey, {
        method: "POST",
        body: JSON.stringify({
          model: cfg.model,
          messages: toWire(system, messages),
          ...(tools.length
            ? {
                tools: tools.map((t) => ({
                  type: "function",
                  function: { name: t.name, description: t.description, parameters: toJsonSchema(t.schema) },
                })),
              }
            : {}),
        }),
      });

      const message = data.choices?.[0]?.message;
      const toolCalls: ToolCall[] | undefined = message?.tool_calls?.map((c) => ({
        id: c.id,
        name: c.function.name,
        args: parseArgs(c.function.arguments),
      }));
      return { text: message?.content ?? undefined, toolCalls: toolCalls?.length ? toolCalls : undefined };
    },
  };
}

/**
 * Comprueba que la API key sirve sin gastar tokens. OpenRouter publica la
 * lista de modelos sin autenticación, así que ahí se consulta la key misma.
 */
export async function verifyApiKey(baseUrl: string, apiKey: string): Promise<void> {
  const path = baseUrl.includes("openrouter.ai") ? "/key" : "/models";
  await request(`${baseUrl}${path}`, apiKey, { method: "GET" });
}
