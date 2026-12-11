import { API_TOOLS } from "./api-tools";
import type { AgentTool } from "./types";

/**
 * Registro de herramientas del agente. Salen del catálogo de la API externa
 * (`lib/api-catalog.ts`): finanzas, tareas, calendario, conceptos, empleo y
 * hackatones, con listar / ver / crear / modificar / eliminar. Cada una invoca
 * la API route real en proceso, con el usuario que fija el webhook de Telegram
 * (ver `app/api/telegram/webhook`).
 *
 * Para cubrir otra operación: agregarla a `API_CATALOG`. Las que escriben
 * quedan con `mutates: true`.
 */
export const TOOLS: AgentTool[] = API_TOOLS;

export function findTool(name: string): AgentTool | undefined {
  return TOOLS.find((t) => t.name === name);
}
