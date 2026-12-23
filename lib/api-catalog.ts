import { z } from "zod";
import { applicationBodySchema, applicationFiltersSchema } from "@/app/api/jobs/applications/_schema";
import { dateKeySchema as medDateSchema, logBodySchema, medicationBodySchema, timeSchema as medTimeSchema } from "@/app/api/medications/_lib";
import { portalBodySchema, portalFiltersSchema } from "@/app/api/jobs/portals/_schema";
import { hackathonBodySchema, hackathonFiltersSchema } from "@/app/api/hackathons/_lib";
import {
  createLabelSchema,
  createTaskSchema,
  patchLabelSchema,
  patchTaskSchema,
  statusSchema,
  taskFiltersSchema,
} from "@/app/api/tasks/_lib";
import {
  createEventSchema,
  deleteRecurrenceSchema,
  eventsQuerySchema,
  patchEventSchema,
  reminderInputSchema,
} from "@/app/api/calendar/_lib";
import {
  conceptFiltersSchema,
  createConceptSchema,
  patchConceptSchema,
} from "@/app/api/concepts/_lib";
import {
  assetSchema,
  createDebtSchema,
  createTransactionSchema,
  creditLineSchema,
  creditMovementSchema,
  debtFiltersSchema,
  debtPaymentSchema,
  monthlySummaryQuerySchema,
  patchAssetSchema,
  patchCreditLineSchema,
  patchDebtSchema,
  patchTransactionSchema,
  transactionFiltersSchema,
} from "@/app/api/finance/_lib";

/**
 * Catálogo de la API externa: una entrada por operación, con los MISMOS
 * esquemas Zod que valida la ruta. De aquí salen la especificación OpenAPI
 * (`/api/openapi.json`) y las herramientas del agente (`lib/agent/tools.ts`),
 * así que añadir una operación aquí la publica en ambos.
 *
 * El scope que pide cada operación es `<module>:read` para GET y
 * `<module>:write` para el resto (ver `lib/token-scopes.ts`).
 */
export const CATALOG_MODULES = ["finance", "tasks", "calendar", "concepts", "jobs", "hackathons", "medications"] as const;
export type CatalogModule = (typeof CATALOG_MODULES)[number];

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface ApiEndpoint {
  /** Nombre de la herramienta / operationId. */
  name: string;
  module: CatalogModule;
  method: HttpMethod;
  /** Relativa a `/api`, con parámetros `{id}`. */
  path: string;
  summary: string;
  query?: z.ZodTypeAny;
  body?: z.ZodTypeAny;
}

export const MODULE_TITLE: Record<CatalogModule, string> = {
  finance: "Finanzas",
  tasks: "Tareas",
  calendar: "Calendario",
  concepts: "Conceptos",
  jobs: "Empleo",
  hackathons: "Hackatones",
  medications: "Medicamentos",
};

/** Esquema de cada parámetro de ruta: `{date}` es un día, el resto ids numéricos. */
export function pathParamSchema(name: string): z.ZodTypeAny {
  return name === "date"
    ? z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("Día YYYY-MM-DD")
    : z.number().int().positive().describe(name === "id" ? "id del recurso" : `id (${name})`);
}

export function pathParams(path: string): string[] {
  return Array.from(path.matchAll(/\{(\w+)\}/g), (m) => m[1]);
}

export const requiredScope = (e: Pick<ApiEndpoint, "module" | "method">) =>
  `${e.module}:${e.method === "GET" ? "read" : "write"}`;

const partial = <T extends z.ZodRawShape>(schema: z.ZodObject<T>) =>
  schema.partial().refine((v) => Object.keys(v).length > 0, { message: "Nada que actualizar" });

/** CRUD estándar de un recurso: listar, ver, crear, editar (parcial) y eliminar. */
function crud(
  module: CatalogModule,
  base: string,
  names: { one: string; many: string },
  label: { one: string; many: string },
  schemas: { query?: z.ZodTypeAny; create: z.ZodTypeAny; patch: z.ZodTypeAny }
): ApiEndpoint[] {
  return [
    { name: `list_${names.many}`, module, method: "GET", path: base, summary: `Lista ${label.many}.`, query: schemas.query },
    { name: `get_${names.one}`, module, method: "GET", path: `${base}/{id}`, summary: `Ver ${label.one} por id.` },
    { name: `create_${names.one}`, module, method: "POST", path: base, summary: `Crea ${label.one}.`, body: schemas.create },
    { name: `update_${names.one}`, module, method: "PATCH", path: `${base}/{id}`, summary: `Modifica ${label.one}; solo los campos enviados.`, body: schemas.patch },
    { name: `delete_${names.one}`, module, method: "DELETE", path: `${base}/{id}`, summary: `Elimina ${label.one} (irreversible).` },
  ];
}

export const API_CATALOG: ApiEndpoint[] = [
  // ── Finanzas ───────────────────────────
  { name: "get_finance_balance", module: "finance", method: "GET", path: "/finance/balance", summary: "Saldo de las fuentes `daily` (Diario) y `savings` (Ahorros) con sus ids (`sourceId`)." },
  { name: "get_monthly_summary", module: "finance", method: "GET", path: "/finance/summary/monthly", summary: "Ingresos, gastos, neto y gasto por categoría de un mes.", query: monthlySummaryQuerySchema },
  ...crud("finance", "/finance/transactions", { one: "transaction", many: "transactions" }, { one: "una transacción (gasto o ingreso; mueve el saldo de su fuente)", many: "transacciones, las más recientes primero" }, {
    query: transactionFiltersSchema,
    create: createTransactionSchema,
    patch: patchTransactionSchema,
  }),
  ...crud("finance", "/finance/debts", { one: "debt", many: "debts" }, { one: "una deuda (no mueve saldo)", many: "deudas, las pendientes primero" }, {
    query: debtFiltersSchema,
    create: createDebtSchema,
    patch: patchDebtSchema,
  }),
  { name: "pay_debt", module: "finance", method: "POST", path: "/finance/debts/{id}/pay", summary: "Registra un abono a una deuda; la marca saldada al completarla.", body: debtPaymentSchema },
  ...crud("finance", "/finance/assets", { one: "asset", many: "assets" }, { one: "un activo", many: "activos" }, { create: assetSchema, patch: patchAssetSchema }),
  ...crud("finance", "/finance/credit-lines", { one: "credit_line", many: "credit_lines" }, { one: "una línea de crédito", many: "líneas de crédito con cupo usado/disponible" }, {
    create: creditLineSchema,
    patch: patchCreditLineSchema,
  }),
  { name: "add_credit_movement", module: "finance", method: "POST", path: "/finance/credit-lines/{id}/movements", summary: "Registra un retiro (`withdrawal`) o pago (`payment`) en una línea de crédito.", body: creditMovementSchema },
  { name: "delete_credit_movement", module: "finance", method: "DELETE", path: "/finance/credit-lines/{id}/movements/{movementId}", summary: "Elimina un movimiento de una línea de crédito." },

  // ── Tareas ─────────────────────────────
  ...crud("tasks", "/tasks", { one: "task", many: "tasks" }, { one: "una tarea", many: "tareas" }, {
    query: taskFiltersSchema,
    create: createTaskSchema,
    patch: patchTaskSchema,
  }),
  { name: "set_task_status", module: "tasks", method: "PATCH", path: "/tasks/{id}/status", summary: "Cambia el estado; al pasar a `done` una tarea recurrente crea la siguiente.", body: statusSchema },
  { name: "get_task_matrix", module: "tasks", method: "GET", path: "/tasks/matrix", summary: "Tareas abiertas agrupadas por cuadrante de Eisenhower." },
  { name: "list_task_labels", module: "tasks", method: "GET", path: "/tasks/labels", summary: "Etiquetas con el número de tareas que las usan." },
  { name: "create_task_label", module: "tasks", method: "POST", path: "/tasks/labels", summary: "Crea una etiqueta (nombre único).", body: createLabelSchema },
  { name: "update_task_label", module: "tasks", method: "PATCH", path: "/tasks/labels/{id}", summary: "Renombra o cambia el color de una etiqueta.", body: patchLabelSchema },
  { name: "delete_task_label", module: "tasks", method: "DELETE", path: "/tasks/labels/{id}", summary: "Elimina una etiqueta (las tareas se conservan)." },

  // ── Calendario ─────────────────────────
  { name: "list_calendar_events", module: "calendar", method: "GET", path: "/calendar/events", summary: "Lista eventos, filtrables por rango de días y categoría.", query: eventsQuerySchema },
  { name: "get_calendar_day", module: "calendar", method: "GET", path: "/calendar/day/{date}", summary: "Eventos y tareas de un día, ordenados por hora." },
  { name: "get_calendar_event", module: "calendar", method: "GET", path: "/calendar/events/{id}", summary: "Ver un evento con sus recordatorios y recurrencia." },
  { name: "create_calendar_event", module: "calendar", method: "POST", path: "/calendar/events", summary: "Crea un evento; con `recurrence` crea toda la serie.", body: createEventSchema },
  { name: "update_calendar_event", module: "calendar", method: "PATCH", path: "/calendar/events/{id}", summary: "Modifica una ocurrencia; solo los campos enviados.", body: patchEventSchema },
  { name: "delete_calendar_event", module: "calendar", method: "DELETE", path: "/calendar/events/{id}", summary: "Elimina un evento; en series, `deleteRecurrence` = this | future | all.", query: deleteRecurrenceSchema },
  { name: "add_event_reminder", module: "calendar", method: "POST", path: "/calendar/events/{id}/reminders", summary: "Agrega un recordatorio a un evento.", body: reminderInputSchema },
  { name: "delete_event_reminder", module: "calendar", method: "DELETE", path: "/calendar/reminders/{id}", summary: "Elimina un recordatorio." },

  // ── Conceptos ──────────────────────────
  ...crud("concepts", "/concepts", { one: "concept", many: "concepts" }, { one: "un concepto del glosario", many: "conceptos del glosario, en orden alfabético" }, {
    query: conceptFiltersSchema,
    create: createConceptSchema,
    patch: patchConceptSchema,
  }),

  // ── Empleo ─────────────────────────────
  ...crud("jobs", "/jobs/applications", { one: "job_application", many: "job_applications" }, { one: "una postulación a empleo", many: "postulaciones a empleos, las más recientes primero" }, {
    query: applicationFiltersSchema,
    create: applicationBodySchema,
    patch: partial(applicationBodySchema),
  }),
  ...crud("jobs", "/jobs/portals", { one: "job_portal", many: "job_portals" }, { one: "un portal de empleo", many: "portales de empleo" }, {
    query: portalFiltersSchema,
    create: portalBodySchema,
    patch: partial(portalBodySchema),
  }),

  // ── Hackatones ─────────────────────────
  ...crud("hackathons", "/hackathons", { one: "hackathon", many: "hackathons" }, { one: "un hackatón", many: "hackatones por fecha de inicio" }, {
    query: hackathonFiltersSchema,
    create: hackathonBodySchema,
    patch: partial(hackathonBodySchema),
  }),

  // ── Medicamentos ───────────────────────
  ...crud("medications", "/medications", { one: "medication", many: "medications" }, { one: "un medicamento con su pauta por fases (`phases`: duración en días, frecuencia `freq`, horas). Sin `startDate` queda sin iniciar: para iniciarlo ahora se hace PATCH con `startDate` de hoy", many: "medicamentos, los activos primero" }, {
    create: medicationBodySchema,
    patch: partial(medicationBodySchema),
  }),
  { name: "get_medications_today", module: "medications", method: "GET", path: "/medications/today", summary: "Tomas que tocan en un día (por defecto hoy) con su estado `pending|taken|skipped|snoozed`, avisos, alertas de fórmulas y próximas tomas.", query: z.object({ date: medDateSchema.optional() }) },
  { name: "log_medication_dose", module: "medications", method: "POST", path: "/medications/{id}/logs", summary: "Marca una toma programada como tomada, omitida o pospuesta (`snoozed` + `snoozedUntil`).", body: logBodySchema },
  { name: "unlog_medication_dose", module: "medications", method: "DELETE", path: "/medications/{id}/logs", summary: "Deshace la marca de una toma.", query: z.object({ date: medDateSchema, time: medTimeSchema }) },
];
