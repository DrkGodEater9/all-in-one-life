import { prismaAdmin } from "@/lib/db";
import { decryptSecret } from "@/lib/secret-box";
import { createOpenAiCompatibleProvider } from "./openai-compatible";
import { LLM_PROVIDERS, isLlmProviderId } from "./providers";
import type { LlmProvider } from "./types";

/**
 * Proveedor global de las variables de entorno (opcional): `AGENT_LLM_API_KEY`,
 * `AGENT_LLM_PROVIDER` (id de LLM_PROVIDERS, por defecto openai) y
 * `AGENT_MODEL`. Sin key devuelve null y el agente responde que no está listo.
 */
export function getLlmProvider(): LlmProvider | null {
  const apiKey = process.env.AGENT_LLM_API_KEY;
  if (!apiKey) return null;
  const id = process.env.AGENT_LLM_PROVIDER ?? "openai";
  const preset = isLlmProviderId(id) ? LLM_PROVIDERS[id] : LLM_PROVIDERS.openai;
  return createOpenAiCompatibleProvider({
    baseUrl: preset.baseUrl,
    apiKey,
    model: process.env.AGENT_MODEL || preset.defaultModel,
  });
}

/**
 * Proveedor de un usuario: el que configuró en Configuración > Modelo de IA,
 * con su propia API key. Si no configuró ninguno, el global (o null).
 */
export async function getLlmProviderForUser(userId: string): Promise<LlmProvider | null> {
  const cfg = await prismaAdmin.agentConfig.findUnique({ where: { userId } });
  if (!cfg || !isLlmProviderId(cfg.provider)) return getLlmProvider();
  return createOpenAiCompatibleProvider({
    baseUrl: LLM_PROVIDERS[cfg.provider].baseUrl,
    apiKey: decryptSecret(cfg.apiKeyEnc),
    model: cfg.model,
  });
}
