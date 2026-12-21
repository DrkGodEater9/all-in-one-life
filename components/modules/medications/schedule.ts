/**
 * Pauta de un medicamento = lista ordenada de fases.
 *
 *   Fase 1: 3 días, todos los días, 08:00 / 14:00 / 20:00
 *   Fase 2: 10 días, todos los días, 08:00 / 20:00
 *   Fase 3: 20 días, un día sí y uno no (cada 2 días), 08:00
 *   Fase 4: 7 días de descanso (sin horas)
 *
 * `days: null` = indefinida (solo tiene sentido en la última fase).
 * Todo es aritmética sobre claves 'YYYY-MM-DD' en UTC, así que no depende de la
 * zona horaria ni del horario de verano.
 */

export const FORMS = [
  "pastilla",
  "capsula",
  "jarabe",
  "gotas",
  "inyeccion",
  "crema",
  "inhalador",
  "sobre",
  "otro",
] as const;
export type MedForm = (typeof FORMS)[number];

export const FORM_LABEL: Record<MedForm, string> = {
  pastilla: "Pastilla",
  capsula: "Cápsula",
  jarabe: "Jarabe",
  gotas: "Gotas",
  inyeccion: "Inyección",
  crema: "Crema / pomada",
  inhalador: "Inhalador",
  sobre: "Sobre",
  otro: "Otro",
};

export const COLORS = ["blue", "green", "red", "amber", "violet", "pink", "teal", "slate"] as const;
export type MedColor = (typeof COLORS)[number];

export const COLOR_LABEL: Record<MedColor, string> = {
  blue: "Azul",
  green: "Verde",
  red: "Rojo",
  amber: "Ámbar",
  violet: "Violeta",
  pink: "Rosa",
  teal: "Turquesa",
  slate: "Gris",
};

/** Hex para el puntico de color (sirve igual en tema claro y oscuro). */
export const COLOR_HEX: Record<MedColor, string> = {
  blue: "#3b82f6",
  green: "#22c55e",
  red: "#ef4444",
  amber: "#f59e0b",
  violet: "#8b5cf6",
  pink: "#ec4899",
  teal: "#14b8a6",
  slate: "#64748b",
};

export interface Phase {
  /** Duración en días calendario; null = sin fin (última fase). */
  days: number | null;
  /** 1 = todos los días, 2 = un día sí y uno no, 3 = cada 3 días… */
  every: number;
  /** Horas "HH:MM". Vacío = fase de descanso (no se toma nada). */
  times: string[];
  /** Dosis propia de esta fase; si falta, se usa la del medicamento. */
  dose?: string | null;
  /** Nombre opcional: "Ataque", "Mantenimiento"… */
  label?: string | null;
}

export interface ScheduleMed {
  startDate: string;
  repeat: boolean;
  active: boolean;
  phases: Phase[];
}

export interface DueInfo {
  phaseIndex: number;
  /** 1-based dentro de la fase */
  dayInPhase: number;
  phaseDays: number | null;
  phase: Phase;
  times: string[];
  dose: string | null;
  /** Día 1-based de toda la pauta (dentro del ciclo actual) */
  dayOfCourse: number;
  cycle: number;
}

const MS_DAY = 86_400_000;

export function parseDateKey(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function formatDateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

export function addDays(key: string, n: number): string {
  return formatDateKey(parseDateKey(key) + n * MS_DAY);
}

export function diffDays(a: string, b: string): number {
  return Math.round((parseDateKey(a) - parseDateKey(b)) / MS_DAY);
}

/** Días que dura toda la pauta, o null si es indefinida. */
export function totalDays(phases: Phase[]): number | null {
  let total = 0;
  for (const p of phases) {
    if (p.days === null) return null;
    total += p.days;
  }
  return total;
}

/** ¿En qué fase cae `date`? null si aún no empieza, ya terminó o está pausado. */
export function phaseAt(med: ScheduleMed, date: string): Omit<DueInfo, "times" | "dose"> | null {
  if (!med.phases.length) return null;
  const offset = diffDays(date, med.startDate);
  if (offset < 0) return null;

  const total = totalDays(med.phases);
  let cycle = 0;
  let rel = offset;
  if (total !== null) {
    if (total <= 0) return null;
    if (offset >= total) {
      if (!med.repeat) return null;
      cycle = Math.floor(offset / total);
      rel = offset % total;
    }
  }

  let acc = 0;
  for (let i = 0; i < med.phases.length; i++) {
    const phase = med.phases[i];
    const len = phase.days;
    if (len === null || rel < acc + len) {
      return {
        phaseIndex: i,
        dayInPhase: rel - acc + 1,
        phaseDays: len,
        phase,
        dayOfCourse: rel + 1,
        cycle,
      };
    }
    acc += len;
  }
  return null;
}

/** Qué hay que tomar ese día (null = nada, ni descanso ni fuera de rango). */
export function dueOn(med: ScheduleMed, date: string): DueInfo | null {
  if (!med.active) return null;
  const at = phaseAt(med, date);
  if (!at) return null;
  const { phase, dayInPhase } = at;
  const every = Math.max(1, phase.every);
  if (!phase.times.length || (dayInPhase - 1) % every !== 0) return null;
  return {
    ...at,
    times: [...phase.times].sort(),
    dose: phase.dose?.trim() ? phase.dose.trim() : null,
  };
}

/** Fecha en que acaba la pauta (último día), o null si no termina nunca. */
export function endDate(med: ScheduleMed): string | null {
  const total = totalDays(med.phases);
  if (total === null || med.repeat || total <= 0) return null;
  return addDays(med.startDate, total - 1);
}

export type CourseState = "pending" | "running" | "finished" | "paused";

export function courseState(med: ScheduleMed, today: string): CourseState {
  if (!med.active) return "paused";
  if (diffDays(today, med.startDate) < 0) return "pending";
  const end = endDate(med);
  if (end && diffDays(today, end) > 0) return "finished";
  return "running";
}

/** Próximo día (desde `from`, incluido) con tomas; busca hasta `limit` días. */
export function nextDueDate(med: ScheduleMed, from: string, limit = 400): string | null {
  for (let i = 0; i <= limit; i++) {
    const d = addDays(from, i);
    if (dueOn(med, d)) return d;
  }
  return null;
}

export function everyLabel(every: number): string {
  if (every <= 1) return "Todos los días";
  if (every === 2) return "Un día sí, uno no";
  return `Cada ${every} días`;
}

export function phaseSummary(p: Phase): string {
  const dur = p.days === null ? "sin fin" : `${p.days} ${p.days === 1 ? "día" : "días"}`;
  if (!p.times.length) return `${dur} · descanso`;
  return `${dur} · ${everyLabel(p.every).toLowerCase()} · ${[...p.times].sort().join(", ")}`;
}
