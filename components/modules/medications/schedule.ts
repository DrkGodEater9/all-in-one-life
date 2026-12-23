/**
 * Pauta de un medicamento = lista ordenada de fases.
 *
 *   Fase 1: 3 días, todos los días, 08:00 / 14:00 / 20:00
 *   Fase 2: 10 días, todos los días, 08:00 / 20:00
 *   Fase 3: 20 días, un día sí y uno no (cada 2 días), 08:00
 *   Fase 4: 7 días de descanso (sin horas)
 *
 * La pauta NO lleva fecha: se configura por duración (30 días = 30 días) y se
 * arranca con "Iniciar ahora", que fija `startDate` (hoy en America/Bogota).
 * Mientras `startDate` es null el medicamento está "sin iniciar".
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
  "topico",
  "spray",
  "champu",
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
  topico: "Tópico (gel, loción)",
  spray: "Spray",
  champu: "Champú",
  inhalador: "Inhalador",
  sobre: "Sobre",
  otro: "Otro",
};

/** Unidad de dosis sugerida por tipo de uso. */
export const DOSE_UNIT_HINT: Record<MedForm, string[]> = {
  pastilla: ["pastilla", "mg"],
  capsula: ["cápsula", "mg"],
  jarabe: ["ml", "cucharada"],
  gotas: ["gotas"],
  inyeccion: ["ml", "unidades"],
  crema: ["aplicación", "capa fina"],
  topico: ["aplicación", "capa fina"],
  spray: ["atomizaciones"],
  champu: ["lavado"],
  inhalador: ["inhalaciones"],
  sobre: ["sobre"],
  otro: ["unidad"],
};

/** ¿Es de aplicación externa? (muestra "zona del cuerpo" e "intercalar con"). */
export const TOPICAL_FORMS: MedForm[] = ["crema", "topico", "spray", "champu", "gotas"];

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

// ── Frecuencia ────────────────────────────────────────────────────────────

/** 1 = lunes … 7 = domingo (ISO). */
export const WEEKDAYS = [
  { n: 1, short: "L", label: "lunes" },
  { n: 2, short: "M", label: "martes" },
  { n: 3, short: "X", label: "miércoles" },
  { n: 4, short: "J", label: "jueves" },
  { n: 5, short: "V", label: "viernes" },
  { n: 6, short: "S", label: "sábado" },
  { n: 7, short: "D", label: "domingo" },
] as const;

export type Freq =
  | { kind: "interval"; every: number }
  | { kind: "weekdays"; days: number[] }
  | { kind: "perWeek"; n: number };

/** Máximo de días por semana sin que dos queden seguidos (7 días en círculo). */
export const MAX_PER_WEEK = 3;

/** Días fijos de "N veces por semana sin días seguidos": nunca hay dos pegados, ni de domingo a lunes. */
export const PER_WEEK_DAYS: Record<number, number[]> = {
  1: [1],
  2: [1, 4],
  3: [1, 3, 5],
};

// ── Horas ─────────────────────────────────────────────────────────────────

export type MomentId = "wake" | "breakfast" | "lunch" | "dinner" | "bed";
export type Moments = Record<MomentId, string>;

export const MOMENT_LABEL: Record<MomentId, string> = {
  wake: "Al despertar",
  breakfast: "Con el desayuno",
  lunch: "Con el almuerzo",
  dinner: "Con la cena",
  bed: "Al acostarme",
};

export const DEFAULT_MOMENTS: Moments = {
  wake: "07:00",
  breakfast: "08:00",
  lunch: "13:00",
  dinner: "19:00",
  bed: "22:30",
};

export type Slot =
  | { kind: "fixed"; time: string }
  | { kind: "moment"; moment: MomentId }
  /** `hours` después de otra toma de la misma fase (`ref` = posición de esa toma). */
  | { kind: "after"; hours: number; ref: number }
  /** `count` veces al día, repartidas entre despertar y acostarse. */
  | { kind: "perDay"; count: number };

export interface Phase {
  /** Duración en días calendario; null = sin fin (última fase). */
  days: number | null;
  /** 1 = todos los días, 2 = un día sí y uno no, 3 = cada 3 días… (si no hay `freq`). */
  every: number;
  /** Horas "HH:MM". Vacío = fase de descanso (no se toma nada). Si hay `slots`, es la última resolución. */
  times: string[];
  /** Dosis propia de esta fase; si falta, se usa la del medicamento. */
  dose?: string | null;
  /** Nombre opcional: "Ataque", "Mantenimiento"… */
  label?: string | null;
  freq?: Freq | null;
  /** Horas flexibles; si existen mandan sobre `times`. */
  slots?: Slot[] | null;
  /** Cómo se escribió la duración (para mostrarla): días, semanas o hasta el control. */
  unit?: "days" | "weeks" | "control" | null;
  /** Con `unit: "control"`: la fase dura hasta esa fecha (el día del control ya no cuenta). */
  controlDate?: string | null;
}

export interface StartAfter {
  medicationId: number;
  /** null = cuando el otro medicamento termine; n = cuando llegue a su fase n (0-based). */
  phase: number | null;
}

export interface ScheduleMed {
  /** null = sin iniciar. */
  startDate: string | null;
  /** 'HH:MM': el día 1 solo cuentan las tomas desde esa hora. */
  startTime?: string | null;
  repeat: boolean;
  active: boolean;
  /** Pausa temporal: no toca hasta esa fecha (inclusive). */
  pausedUntil?: string | null;
  phases: Phase[];
}

export interface ScheduleCtx {
  moments?: Partial<Moments> | null;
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

/** 1 = lunes … 7 = domingo. */
export function isoWeekday(key: string): number {
  const d = new Date(parseDateKey(key)).getUTCDay();
  return d === 0 ? 7 : d;
}

export function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export function fromMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// ── Resolución de horas ───────────────────────────────────────────────────

export function mergeMoments(m?: Partial<Moments> | null): Moments {
  return { ...DEFAULT_MOMENTS, ...(m ?? {}) };
}

/** Convierte las horas flexibles de una fase en horas "HH:MM" concretas, ordenadas y sin repetir. */
export function resolveSlots(slots: Slot[], momentsIn?: Partial<Moments> | null): string[] {
  const moments = mergeMoments(momentsIn);
  const out: Array<string[]> = [];
  slots.forEach((s, i) => {
    if (s.kind === "fixed") out.push([s.time]);
    else if (s.kind === "moment") out.push([moments[s.moment]]);
    else if (s.kind === "perDay") {
      const n = Math.max(1, Math.min(12, Math.floor(s.count)));
      const a = toMinutes(moments.wake);
      const b = toMinutes(moments.bed);
      if (n === 1) out.push([fromMinutes(a)]);
      else {
        const span = Math.max(0, b - a);
        out.push(
          Array.from({ length: n }, (_, k) => fromMinutes(Math.round((a + (span * k) / (n - 1)) / 5) * 5))
        );
      }
    } else {
      const ref = out[s.ref];
      // Solo se puede referir a una toma anterior (evita ciclos).
      const base = s.ref < i && ref?.length ? toMinutes(ref[0]) : null;
      const t = base === null ? null : base + Math.round(s.hours * 60);
      out.push(t !== null && t < 24 * 60 ? [fromMinutes(t)] : []);
    }
  });
  return [...new Set(out.flat())].sort();
}

/** Horas efectivas de una fase hoy (las flexibles se recalculan con los momentos actuales). */
export function phaseTimes(phase: Phase, ctx?: ScheduleCtx): string[] {
  if (phase.slots?.length) return resolveSlots(phase.slots, ctx?.moments);
  return [...phase.times].sort();
}

export function phaseFreq(phase: Phase): Freq {
  return phase.freq ?? { kind: "interval", every: Math.max(1, phase.every) };
}

/** ¿Toca ese día según la frecuencia? `dayInPhase` es 1-based. */
export function freqDue(freq: Freq, dayInPhase: number, date: string): boolean {
  if (freq.kind === "interval") return (dayInPhase - 1) % Math.max(1, freq.every) === 0;
  if (freq.kind === "weekdays") return freq.days.includes(isoWeekday(date));
  return (PER_WEEK_DAYS[Math.max(1, Math.min(MAX_PER_WEEK, freq.n))] ?? []).includes(isoWeekday(date));
}

// ── Duración ──────────────────────────────────────────────────────────────

/**
 * Fases con la duración real: las que van "hasta el control" se recalculan a
 * partir de cuándo empiezan. Si algo antes cambia, las siguientes se corren solas.
 */
export function effectivePhases(med: { startDate: string | null; phases: Phase[] }): Phase[] {
  let acc = 0;
  return med.phases.map((p) => {
    let days = p.days;
    if (p.unit === "control" && p.controlDate && med.startDate) {
      days = Math.max(1, diffDays(p.controlDate, addDays(med.startDate, acc)));
    }
    if (days !== null) acc += days;
    return days === p.days ? p : { ...p, days };
  });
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

/** ¿En qué fase cae `date`? null si aún no empieza, ya terminó o no hay inicio. */
export function phaseAt(med: ScheduleMed, date: string): Omit<DueInfo, "times" | "dose"> | null {
  if (!med.phases.length || !med.startDate) return null;
  const offset = diffDays(date, med.startDate);
  if (offset < 0) return null;

  const phases = effectivePhases(med);
  const total = totalDays(phases);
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
  for (let i = 0; i < phases.length; i++) {
    const phase = phases[i];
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
export function dueOn(med: ScheduleMed, date: string, ctx?: ScheduleCtx): DueInfo | null {
  if (!med.active || !med.startDate) return null;
  if (med.pausedUntil && date <= med.pausedUntil) return null;
  const at = phaseAt(med, date);
  if (!at) return null;
  const { phase, dayInPhase } = at;
  let times = phaseTimes(phase, ctx);
  if (!times.length || !freqDue(phaseFreq(phase), dayInPhase, date)) return null;
  // El día de inicio solo cuentan las tomas desde la hora en que se inició.
  if (med.startTime && date === med.startDate) times = times.filter((t) => t >= med.startTime!);
  if (!times.length) return null;
  return {
    ...at,
    times,
    dose: phase.dose?.trim() ? phase.dose.trim() : null,
  };
}

/** Fecha en que acaba la pauta (último día), o null si no termina nunca. */
export function endDate(med: ScheduleMed): string | null {
  if (!med.startDate) return null;
  const total = totalDays(effectivePhases(med));
  if (total === null || med.repeat || total <= 0) return null;
  return addDays(med.startDate, total - 1);
}

export type CourseState = "notStarted" | "pending" | "running" | "finished" | "paused";

export function courseState(med: ScheduleMed, today: string): CourseState {
  if (!med.active) return "paused";
  if (!med.startDate) return "notStarted";
  if (med.pausedUntil && today <= med.pausedUntil) return "paused";
  if (diffDays(today, med.startDate) < 0) return "pending";
  const end = endDate(med);
  if (end && diffDays(today, end) > 0) return "finished";
  return "running";
}

/** Próximo día (desde `from`, incluido) con tomas; busca hasta `limit` días. */
export function nextDueDate(med: ScheduleMed, from: string, limit = 400, ctx?: ScheduleCtx): string | null {
  for (let i = 0; i <= limit; i++) {
    const d = addDays(from, i);
    if (dueOn(med, d, ctx)) return d;
  }
  return null;
}

/** Próxima toma estrictamente después de (`date`, `time`). */
export function nextDose(
  med: ScheduleMed,
  after: { date: string; time: string },
  limit = 400,
  ctx?: ScheduleCtx
): { date: string; time: string } | null {
  for (let i = 0; i <= limit; i++) {
    const d = addDays(after.date, i);
    const due = dueOn(med, d, ctx);
    if (!due) continue;
    const t = due.times.find((x) => i > 0 || x > after.time);
    if (t) return { date: d, time: t };
  }
  return null;
}

// ── Dependencias entre medicamentos ───────────────────────────────────────

export interface DepMed extends ScheduleMed {
  id: number;
  startAfter?: StartAfter | null;
}

export type StartError = "cycle" | "missing" | "never" | "unreachable" | "waiting";

export interface StartResolution {
  /** Día 1 real; null si aún no se sabe. */
  start: string | null;
  dependent: boolean;
  error?: StartError;
}

export const START_ERROR_LABEL: Record<StartError, string> = {
  cycle: "La dependencia da vueltas en círculo (A espera a B y B a A)",
  missing: "El medicamento del que depende ya no existe",
  never: "El medicamento del que depende nunca termina",
  unreachable: "El medicamento del que depende no tiene esa fase",
  waiting: "Espera a que el otro medicamento se inicie",
};

/**
 * Día 1 real de cada medicamento. Los que dependen de otro ("empieza cuando
 * llegue a la fase 3 de A") se calculan a partir de cuándo empieza ese.
 */
export function resolveStarts(meds: DepMed[]): Map<number, StartResolution> {
  const byId = new Map(meds.map((m) => [m.id, m]));
  const memo = new Map<number, StartResolution>();

  const resolve = (id: number, stack: Set<number>): StartResolution => {
    const hit = memo.get(id);
    if (hit) return hit;
    const m = byId.get(id)!;
    let res: StartResolution;
    if (!m.startAfter) {
      res = { start: m.startDate, dependent: false };
    } else if (stack.has(id)) {
      res = { start: null, dependent: true, error: "cycle" };
    } else {
      const target = byId.get(m.startAfter.medicationId);
      if (!target) res = { start: null, dependent: true, error: "missing" };
      else {
        const t = resolve(target.id, new Set(stack).add(id));
        if (t.error && t.error !== "waiting") res = { start: null, dependent: true, error: t.error };
        else if (!t.start) res = { start: null, dependent: true, error: "waiting" };
        else {
          const tm: ScheduleMed = { ...target, startDate: t.start };
          const eff = effectivePhases(tm);
          const k = m.startAfter.phase;
          if (k === null) {
            const end = endDate(tm);
            res = end
              ? { start: addDays(end, 1), dependent: true }
              : { start: null, dependent: true, error: "never" };
          } else if (k < 0 || k >= eff.length) {
            res = { start: null, dependent: true, error: "unreachable" };
          } else {
            const before = eff.slice(0, k).reduce((n, p) => n + (p.days ?? 0), 0);
            res = { start: addDays(t.start, before), dependent: true };
          }
        }
      }
    }
    memo.set(id, res);
    return res;
  };

  for (const m of meds) resolve(m.id, new Set());
  return memo;
}

/** El medicamento con su día 1 ya resuelto (para pasarlo a dueOn). */
export function withResolvedStart<T extends DepMed>(m: T, r: StartResolution | undefined): T {
  return r?.dependent ? { ...m, startDate: r.start } : m;
}

// ── Textos ────────────────────────────────────────────────────────────────

export function everyLabel(every: number): string {
  if (every <= 1) return "Todos los días";
  if (every === 2) return "Un día sí, uno no";
  return `Cada ${every} días`;
}

export function freqLabel(f: Freq): string {
  if (f.kind === "interval") return everyLabel(f.every);
  if (f.kind === "perWeek") return `${f.n} ${f.n === 1 ? "vez" : "veces"} por semana, sin días seguidos`;
  const days = [...f.days].sort((a, b) => a - b);
  return days.map((d) => WEEKDAYS[d - 1]?.label.slice(0, 3)).join(", ");
}

export function durationLabel(p: Phase): string {
  if (p.days === null) return "sin fin";
  if (p.unit === "control") return p.controlDate ? `hasta el control (${p.controlDate})` : "hasta el control";
  if (p.unit === "weeks" && p.days % 7 === 0) {
    const w = p.days / 7;
    return `${w} ${w === 1 ? "semana" : "semanas"}`;
  }
  return `${p.days} ${p.days === 1 ? "día" : "días"}`;
}

export function slotLabel(s: Slot): string {
  if (s.kind === "fixed") return s.time;
  if (s.kind === "moment") return MOMENT_LABEL[s.moment].toLowerCase();
  if (s.kind === "perDay") return `${s.count} veces al día`;
  return `${s.hours} h después de la toma ${s.ref + 1}`;
}

export function phaseSummary(p: Phase, ctx?: ScheduleCtx): string {
  const dur = durationLabel(p);
  const times = phaseTimes(p, ctx);
  if (!times.length) return `${dur} · descanso`;
  return `${dur} · ${freqLabel(phaseFreq(p)).toLowerCase()} · ${times.join(", ")}`;
}

/** Plantillas de fase listas para agregar. */
export const PHASE_TEMPLATES: Array<{ name: string; phase: Phase }> = [
  { name: "Diario por 7 días", phase: { days: 7, every: 1, times: ["08:00"], unit: "days" } },
  { name: "Mañana y noche por 15 días", phase: { days: 15, every: 1, times: ["08:00", "20:00"], unit: "days" } },
  { name: "Noche por medio por 30 días", phase: { days: 30, every: 2, times: ["20:00"], unit: "days" } },
  {
    name: "3 noches por semana, 4 semanas",
    phase: { days: 28, every: 1, times: ["20:00"], unit: "weeks", freq: { kind: "perWeek", n: 3 } },
  },
  { name: "Descanso 7 días", phase: { days: 7, every: 1, times: [], unit: "days" } },
  { name: "Hasta el control", phase: { days: 30, every: 1, times: ["08:00"], unit: "control", controlDate: null } },
];
