import { addMonths, differenceInCalendarDays } from "date-fns";
import { HACKATHON_TZ } from "./constants";
import type { Hackathon } from "./types";

const DATE_FMT = new Intl.DateTimeFormat("es-CO", {
  timeZone: HACKATHON_TZ,
  day: "numeric",
  month: "short",
  year: "numeric",
});
const TIME_FMT = new Intl.DateTimeFormat("es-CO", {
  timeZone: HACKATHON_TZ,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
const PARTS_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: HACKATHON_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function parts(iso: string) {
  const p = Object.fromEntries(
    PARTS_FMT.formatToParts(new Date(iso)).map((x) => [x.type, x.value])
  );
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

/** "12 dic 2026, 13:00" (hora de Bogotá); sin hora si es medianoche (fecha sin hora). */
export function formatInstant(iso: string | null): string {
  if (!iso) return "—";
  const { time } = parts(iso);
  const date = DATE_FMT.format(new Date(iso));
  return time === "00:00" ? date : `${date}, ${TIME_FMT.format(new Date(iso))}`;
}

/** ISO → valor de <input type="datetime-local"> en hora de Bogotá. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const { date, time } = parts(iso);
  return `${date}T${time}`;
}

/** Valor de <input type="datetime-local"> (Bogotá, UTC−5 todo el año) → ISO con offset. */
export function fromLocalInput(value: string): string | null {
  return value ? `${value}:00-05:00` : null;
}

const MS_DAY = 86_400_000;

/** Días enteros (hora de Bogotá) desde hoy hasta la fecha; negativo si ya pasó. */
export function daysUntil(iso: string, now: Date = new Date()): number {
  const target = Date.parse(`${parts(iso).date}T00:00:00Z`);
  const today = Date.parse(`${parts(now.toISOString()).date}T00:00:00Z`);
  return Math.round((target - today) / MS_DAY);
}

/** "2026-12-04" → Date local a medianoche (para aritmética de calendario sin husos). */
function localDay(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export interface Span {
  months: number;
  days: number;
  /** true si la fecha ya pasó. */
  past: boolean;
}

/** Meses y días de calendario entre hoy y la fecha (hora de Bogotá). */
export function spanTo(iso: string, now: Date = new Date()): Span {
  const from = localDay(parts(now.toISOString()).date);
  const to = localDay(parts(iso).date);
  const past = to < from;
  const [a, b] = past ? [to, from] : [from, to];
  let months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (addMonths(a, months) > b) months -= 1;
  return { months, days: differenceInCalendarDays(b, addMonths(a, months)), past };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "1 mes y 21 días", "3 meses", "5 días". */
export function formatSpan({ months, days }: Span): string {
  const parts: string[] = [];
  if (months > 0) parts.push(plural(months, "mes", "meses"));
  if (days > 0 || months === 0) parts.push(plural(days, "día", "días"));
  return parts.join(" y ");
}

/** "hoy", "mañana", "en 1 mes y 21 días", "hace 2 meses". */
export function relativeDays(iso: string, now?: Date): string {
  const d = daysUntil(iso, now);
  if (d === 0) return "hoy";
  if (d === 1) return "mañana";
  if (d === -1) return "ayer";
  const span = formatSpan(spanTo(iso, now));
  return d > 0 ? `en ${span}` : `hace ${span}`;
}

/** Hitos con fecha de un hackatón, en orden cronológico típico. */
export const MILESTONES = [
  ["signupOpensAt", "Abre inscripción"],
  ["signupClosesAt", "Cierra inscripción"],
  ["startsAt", "Inicio"],
  ["endsAt", "Fin"],
  ["submissionDueAt", "Entrega del proyecto"],
  ["finalsStartsAt", "Inicio de finales"],
  ["finalsEndsAt", "Fin de finales"],
  ["resultsAt", "Resultados"],
] as const satisfies readonly (readonly [keyof Hackathon, string])[];

export const ARCHIVED = new Set(["finalizado", "descartado"]);

/** Próximo hito aún por llegar (hoy cuenta) — lo que más importa mirar. */
export function nextMilestone(h: Hackathon, now: Date = new Date()) {
  let best: { label: string; iso: string } | null = null;
  for (const [key, label] of MILESTONES) {
    const iso = h[key];
    if (!iso || daysUntil(iso, now) < 0) continue;
    if (!best || Date.parse(iso) < Date.parse(best.iso)) best = { label, iso };
  }
  return best;
}

/** Activos primero, por próximo hito; los sin fecha después; archivados al final. */
export function sortHackathons(list: Hackathon[], now: Date = new Date()): Hackathon[] {
  const rank = (h: Hackathon) => {
    if (ARCHIVED.has(h.status)) return Number.MAX_VALUE;
    const n = nextMilestone(h, now);
    return n ? Date.parse(n.iso) : Number.MAX_SAFE_INTEGER;
  };
  return [...list].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "es"));
}

// ── Filtros y orden ───────────────────────────────────────────────────────
export type StatusFilter = "active" | "all" | Hackathon["status"];
export type SortKey = "next" | "start" | "name" | "recent";

export interface Filters {
  search: string;
  status: StatusFilter;
  modality: "all" | Hackathon["modality"];
  platform: "all" | string;
  onlyApplied: boolean;
  onlyPending: boolean;
  sort: SortKey;
}

export const DEFAULT_FILTERS: Filters = {
  search: "",
  status: "active",
  modality: "all",
  platform: "all",
  onlyApplied: false,
  onlyPending: false,
  sort: "next",
};

export function hasActiveFilters(f: Filters): boolean {
  return (
    f.search.trim() !== "" ||
    f.status !== DEFAULT_FILTERS.status ||
    f.modality !== "all" ||
    f.platform !== "all" ||
    f.onlyApplied ||
    f.onlyPending
  );
}

/** Minúsculas y sin tildes, para buscar "datathon" y "Datatón" igual. */
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function matchesSearch(h: Hackathon, q: string): boolean {
  const haystack = fold(
    [h.name, h.organizer, h.platform, h.location, h.theme, h.prizes, h.notes, h.teammates, h.learnings, ...h.pending]
      .filter(Boolean)
      .join(" ")
  );
  return fold(q)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}

export function filterHackathons(list: Hackathon[], f: Filters, now: Date = new Date()): Hackathon[] {
  const kept = list.filter((h) => {
    if (f.status === "active" ? ARCHIVED.has(h.status) : f.status !== "all" && h.status !== f.status) {
      return false;
    }
    if (f.modality !== "all" && h.modality !== f.modality) return false;
    if (f.platform !== "all" && h.platform !== f.platform) return false;
    if (f.onlyApplied && !h.applied) return false;
    if (f.onlyPending && h.pending.length === 0) return false;
    return f.search.trim() === "" || matchesSearch(h, f.search);
  });

  const byName = (a: Hackathon, b: Hackathon) => a.name.localeCompare(b.name, "es");
  switch (f.sort) {
    case "name":
      return kept.sort(byName);
    case "recent":
      return kept.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    case "start":
      return kept.sort(
        (a, b) =>
          (a.startsAt ? Date.parse(a.startsAt) : Infinity) -
            (b.startsAt ? Date.parse(b.startsAt) : Infinity) || byName(a, b)
      );
    default:
      return sortHackathons(kept, now);
  }
}

// ── Progreso del evento ───────────────────────────────────────────────────
export interface EventProgress {
  /** 0–100 */
  percent: number;
  /** Día actual del evento (1 = primer día) y total de días. */
  day: number;
  totalDays: number;
}

/** Solo si el evento está en marcha (entre inicio y fin); si no, null. */
export function eventProgress(h: Hackathon, now: Date = new Date()): EventProgress | null {
  if (!h.startsAt || !h.endsAt || ARCHIVED.has(h.status)) return null;
  const start = Date.parse(h.startsAt);
  const end = Date.parse(h.endsAt);
  const t = now.getTime();
  if (t < start || t > end || end <= start) return null;
  return {
    percent: Math.round(((t - start) / (end - start)) * 100),
    day: daysUntil(now.toISOString(), new Date(start)) + 1,
    totalDays: daysUntil(h.endsAt, new Date(start)) + 1,
  };
}

/** Urgencia de una cuenta regresiva para colorearla. */
export function urgency(days: number): "today" | "soon" | "later" {
  return days <= 0 ? "today" : days <= 7 ? "soon" : "later";
}

export interface AgendaItem {
  iso: string;
  label: string;
  hackathon: Hackathon;
}

export type AgendaWhen = "upcoming" | "past";

/**
 * Qué hackatones entran en la Cronología. Con el filtro por defecto ("Activos")
 * también van los finalizados: sus fechas pasadas y sus resultados pendientes
 * son parte de la historia. Los descartados solo si se filtran a propósito.
 */
export function timelineHackathons(list: Hackathon[], f: Filters, now: Date = new Date()): Hackathon[] {
  if (f.status !== "active") return filterHackathons(list, f, now);
  return filterHackathons(list, { ...f, status: "all" }, now).filter((h) => h.status !== "descartado");
}

/**
 * Hitos de la Cronología: los que vienen (hoy cuenta), del más cercano al más
 * lejano, o los que ya pasaron, del más reciente al más antiguo.
 */
export function agenda(list: Hackathon[], when: AgendaWhen, now: Date = new Date()): AgendaItem[] {
  const past = when === "past";
  const items: AgendaItem[] = [];
  for (const h of list) {
    for (const [key, label] of MILESTONES) {
      const iso = h[key];
      if (iso && daysUntil(iso, now) < 0 === past) items.push({ iso, label, hackathon: h });
    }
  }
  return items.sort((a, b) => (past ? -1 : 1) * (Date.parse(a.iso) - Date.parse(b.iso)));
}
