import { z, call, clean, ID } from "../lib.mjs";

const STATUS = z.enum(["aun_no_abre", "inscrito", "en_curso", "entregado", "finalizado", "descartado"]);
const MODALITY = z.enum(["online", "presencial", "hibrida"]);
const CONFIDENCE = z.enum(["confirmada", "estimada", "incierta"]);
const WHEN = z
  .string()
  .describe("ISO 8601 con offset (2026-12-12T13:00:00-05:00) o YYYY-MM-DD (00:00 de Bogotá)");

const fields = {
  organizer: z.string().optional(),
  modality: MODALITY.optional().describe("Por defecto: online"),
  location: z.string().optional(),
  url: z.string().optional().describe("Página del evento; cadena vacía para quitarla"),
  signupUrl: z.string().optional().describe("Enlace de inscripción; cadena vacía para quitarlo"),
  platform: z.string().optional().describe("Devpost, Luma, Kaggle…"),
  status: STATUS.optional().describe("Por defecto: aun_no_abre"),
  applied: z.boolean().optional().describe("Ya se postuló/inscribió"),
  appliedAt: WHEN.optional(),
  signupOpensAt: WHEN.optional(),
  signupClosesAt: WHEN.optional(),
  startsAt: WHEN.optional(),
  endsAt: WHEN.optional(),
  submissionDueAt: WHEN.optional(),
  finalsStartsAt: WHEN.optional(),
  finalsEndsAt: WHEN.optional(),
  teamSize: z.string().optional(),
  theme: z.string().optional(),
  prizes: z.string().optional(),
  eligibility: z.string().optional(),
  answersSent: z.string().optional(),
  pending: z.array(z.string()).optional().describe("Lista COMPLETA de pendientes (reemplaza la anterior)"),
  datesConfidence: CONFIDENCE.optional(),
  notes: z.string().optional(),
  resultsAt: WHEN.optional().describe("Fecha en que anuncian los resultados"),
  result: z.enum(["ganador", "finalista", "participe", "no_entregue"]).nullable().optional(),
  projectUrl: z.string().optional().describe("Enlace al proyecto; cadena vacía para quitarlo"),
  repoUrl: z.string().optional().describe("Enlace al repositorio; cadena vacía para quitarlo"),
  demoUrl: z.string().optional().describe("Enlace a la demo; cadena vacía para quitarlo"),
  teammates: z.string().optional().describe("Con quién participó"),
  learnings: z.string().optional().describe("Qué aprendió"),
};

const DATE_KEYS = [
  "signupOpensAt",
  "signupClosesAt",
  "startsAt",
  "endsAt",
  "submissionDueAt",
  "finalsStartsAt",
  "finalsEndsAt",
  "resultsAt",
];

export function register(tool) {
  tool(
    "list_hackathons",
    "Hackatones: lista los hackatones/concursos que sigue el usuario, ordenados por fecha de inicio. Fechas en ISO UTC; muéstralas en hora de Bogotá. Filtra por estado si hace falta.",
    {
      status: STATUS.optional().describe("Filtra por estado"),
      upcoming: z.boolean().optional().describe("Solo los que aún no terminaron (excluye finalizado/descartado)"),
    },
    async ({ status, upcoming }) => {
      const all = await call("GET", `/hackathons${status ? `?status=${status}` : ""}`);
      return upcoming ? all.filter((h) => !["finalizado", "descartado"].includes(h.status)) : all;
    }
  );

  tool(
    "next_hackathon_dates",
    "Hackatones: próximos hitos con fecha (apertura/cierre de inscripción, inicio, fin, entrega, finales, resultados) de los hackatones activos (y resultados pendientes de los finalizados), en orden cronológico, desde hoy.",
    { days: z.number().int().positive().optional().describe("Solo hitos dentro de estos días; por defecto todos") },
    async ({ days }) => {
      const now = Date.now();
      const limit = days ? now + days * 86_400_000 : Infinity;
      const all = await call("GET", "/hackathons");
      const events = [];
      for (const h of all) {
        if (h.status === "descartado") continue;
        for (const key of h.status === "finalizado" ? ["resultsAt"] : DATE_KEYS) {
          const at = h[key];
          if (at && Date.parse(at) >= now && Date.parse(at) <= limit) {
            events.push({ at, milestone: key, id: h.id, name: h.name, status: h.status, datesConfidence: h.datesConfidence });
          }
        }
      }
      return events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    }
  );

  tool("get_hackathon", "Hackatones: un hackatón por id, con todas sus fechas y pendientes.", { id: ID }, ({ id }) =>
    call("GET", `/hackathons/${id}`)
  );

  tool(
    "add_hackathon",
    "Hackatones: agrega un hackatón a seguir. Si no sabe una fecha, omítela.",
    { name: z.string().describe("Nombre"), slug: z.string().optional().describe("Id legible: minúsculas, números y guiones"), ...fields },
    (args) => call("POST", "/hackathons", args)
  );

  tool(
    "update_hackathon",
    "Hackatones: actualiza un hackatón (estado, fechas, pendientes…). Solo se modifican los campos enviados; null borra una fecha. Para marcar un pendiente como hecho, envía `pending` con la lista sin ese elemento.",
    {
      id: ID,
      name: z.string().optional(),
      ...Object.fromEntries(
        Object.entries(fields).map(([k, v]) => [
          k,
          DATE_KEYS.includes(k) || k === "appliedAt" ? WHEN.nullable().optional() : v,
        ])
      ),
    },
    ({ id, ...patch }) => call("PATCH", `/hackathons/${id}`, clean(patch))
  );

  tool(
    "delete_hackathon",
    "Hackatones: elimina un hackatón por id. Irreversible: confírmalo con el usuario antes.",
    { id: ID },
    ({ id }) => call("DELETE", `/hackathons/${id}`)
  );
}
