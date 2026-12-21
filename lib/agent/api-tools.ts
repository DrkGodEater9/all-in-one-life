import { z } from "zod";
import { NextRequest } from "next/server";
import { API_CATALOG, pathParamSchema, pathParams, type ApiEndpoint } from "@/lib/api-catalog";
import { objectShape } from "@/lib/zod-json-schema";
import type { AgentTool } from "./types";

/**
 * Herramientas del agente generadas desde `API_CATALOG`: cada una invoca la
 * API route real en proceso (misma validación, mismas reglas de negocio y
 * mismas respuestas que ve un cliente con token). El usuario sale del
 * contexto que fija el webhook con `runAsUser`; `withAuth` lo reconoce.
 */

type Handler = (req: NextRequest, segment?: { params: Record<string, string> }) => Promise<Response>;
type RouteModule = Partial<Record<ApiEndpoint["method"], Handler>>;

// Imports estáticos (perezosos) para que el bundler incluya cada ruta.
const ROUTES: Record<string, () => Promise<unknown>> = {
  "/finance/balance": () => import("@/app/api/finance/balance/route"),
  "/finance/summary/monthly": () => import("@/app/api/finance/summary/monthly/route"),
  "/finance/transactions": () => import("@/app/api/finance/transactions/route"),
  "/finance/transactions/{id}": () => import("@/app/api/finance/transactions/[id]/route"),
  "/finance/debts": () => import("@/app/api/finance/debts/route"),
  "/finance/debts/{id}": () => import("@/app/api/finance/debts/[id]/route"),
  "/finance/debts/{id}/pay": () => import("@/app/api/finance/debts/[id]/pay/route"),
  "/finance/assets": () => import("@/app/api/finance/assets/route"),
  "/finance/assets/{id}": () => import("@/app/api/finance/assets/[id]/route"),
  "/finance/credit-lines": () => import("@/app/api/finance/credit-lines/route"),
  "/finance/credit-lines/{id}": () => import("@/app/api/finance/credit-lines/[id]/route"),
  "/finance/credit-lines/{id}/movements": () => import("@/app/api/finance/credit-lines/[id]/movements/route"),
  "/finance/credit-lines/{id}/movements/{movementId}": () =>
    import("@/app/api/finance/credit-lines/[id]/movements/[movementId]/route"),
  "/tasks": () => import("@/app/api/tasks/route"),
  "/tasks/{id}": () => import("@/app/api/tasks/[id]/route"),
  "/tasks/{id}/status": () => import("@/app/api/tasks/[id]/status/route"),
  "/tasks/matrix": () => import("@/app/api/tasks/matrix/route"),
  "/tasks/labels": () => import("@/app/api/tasks/labels/route"),
  "/tasks/labels/{id}": () => import("@/app/api/tasks/labels/[id]/route"),
  "/calendar/events": () => import("@/app/api/calendar/events/route"),
  "/calendar/events/{id}": () => import("@/app/api/calendar/events/[id]/route"),
  "/calendar/events/{id}/reminders": () => import("@/app/api/calendar/events/[id]/reminders/route"),
  "/calendar/reminders/{id}": () => import("@/app/api/calendar/reminders/[id]/route"),
  "/calendar/day/{date}": () => import("@/app/api/calendar/day/[date]/route"),
  "/concepts": () => import("@/app/api/concepts/route"),
  "/concepts/{id}": () => import("@/app/api/concepts/[id]/route"),
  "/jobs/applications": () => import("@/app/api/jobs/applications/route"),
  "/jobs/applications/{id}": () => import("@/app/api/jobs/applications/[id]/route"),
  "/jobs/portals": () => import("@/app/api/jobs/portals/route"),
  "/jobs/portals/{id}": () => import("@/app/api/jobs/portals/[id]/route"),
  "/hackathons": () => import("@/app/api/hackathons/route"),
  "/hackathons/{id}": () => import("@/app/api/hackathons/[id]/route"),
  "/medications": () => import("@/app/api/medications/route"),
  "/medications/{id}": () => import("@/app/api/medications/[id]/route"),
  "/medications/today": () => import("@/app/api/medications/today/route"),
  "/medications/{id}/logs": () => import("@/app/api/medications/[id]/logs/route"),
};

/** Ejecuta una operación del catálogo como si llegara por HTTP y devuelve su JSON. */
export async function invokeEndpoint(endpoint: ApiEndpoint, args: Record<string, unknown>) {
  const load = ROUTES[endpoint.path];
  const handler = load && ((await load()) as RouteModule)[endpoint.method];
  if (!handler) throw new Error(`Ruta sin handler: ${endpoint.method} ${endpoint.path}`);

  const params: Record<string, string> = {};
  let path = endpoint.path;
  for (const name of pathParams(endpoint.path)) {
    params[name] = String(args[name]);
    path = path.replace(`{${name}}`, encodeURIComponent(params[name]));
  }

  const url = new URL(`http://internal/api${path}`);
  const queryKeys = Object.keys(endpoint.query ? objectShape(endpoint.query) : {});
  for (const key of queryKeys) {
    const value = args[key];
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
  }

  let body: Record<string, unknown> | undefined;
  if (endpoint.body) {
    const bodyKeys = Object.keys(objectShape(endpoint.body));
    body = Object.fromEntries(bodyKeys.filter((k) => args[k] !== undefined).map((k) => [k, args[k]]));
  }

  const res = await handler(
    new NextRequest(url, {
      method: endpoint.method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    }),
    { params }
  );
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  return res.ok ? data : { status: res.status, ...data };
}

/** Argumentos planos de la herramienta: parámetros de ruta + query + cuerpo. */
function argsSchema(endpoint: ApiEndpoint) {
  const shape: z.ZodRawShape = {};
  for (const name of pathParams(endpoint.path)) shape[name] = pathParamSchema(name);
  if (endpoint.query) Object.assign(shape, objectShape(endpoint.query));
  if (endpoint.body) {
    // Un PATCH trae todo opcional; un POST conserva lo obligatorio.
    Object.assign(shape, objectShape(endpoint.body));
  }
  return z.object(shape);
}

export const API_TOOLS: AgentTool[] = API_CATALOG.map((endpoint) => ({
  name: endpoint.name,
  description: endpoint.summary,
  schema: argsSchema(endpoint),
  mutates: endpoint.method !== "GET",
  run: (args: Record<string, unknown>) => invokeEndpoint(endpoint, args),
}));
