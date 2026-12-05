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

export function relativeDays(iso: string, now?: Date): string {
  const d = daysUntil(iso, now);
  if (d === 0) return "hoy";
  if (d === 1) return "mañana";
  if (d === -1) return "ayer";
  return d > 0 ? `en ${d} días` : `hace ${-d} días`;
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
