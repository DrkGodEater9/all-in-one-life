import type { LlmProvider } from "./types";

/**
 * Devuelve el proveedor de LLM configurado.
 *
 * PENDIENTE: implementar un `LlmProvider` real (con la API del proveedor
 * elegido, vía `fetch` o su SDK) y devolverlo aquí cuando haya `AGENT_LLM_API_KEY` /
 * `AGENT_MODEL`. Hasta entonces el agente responde que no está listo.
 */
export function getLlmProvider(): LlmProvider | null {
  return null;
}
