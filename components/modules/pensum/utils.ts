import {
  MAX_GRADE,
  MIN_GRADE,
  PASSING_GRADE,
  PENSUM_SLOTS,
  ROUTE_IDS,
  SLOT_KEYS,
  type PensumSlot,
} from "./catalog";

/** Materia marcada como vista (o en curso). */
export interface TakenCourse {
  /** Semestre (1, 2, 3…) en que la cursaste; puede no coincidir con su nivel. */
  period: number;
  /** Nota definitiva 0.0–5.0. null = la estás cursando, sin nota aún. */
  grade: number | null;
  /** Para extrínsecas y electivas: cuál viste. */
  name?: string;
}

export interface PensumProgress {
  route: string;
  courses: Record<string, TakenCourse>;
}

export const EMPTY_PROGRESS: PensumProgress = { route: "general", courses: {} };

export const STORAGE_KEY = "pensum-sistemas-v1";

/** Lee lo guardado descartando lo que ya no encaje con la malla o la escala. */
export function parseProgress(raw: string | null): PensumProgress {
  if (!raw) return EMPTY_PROGRESS;
  try {
    const data = JSON.parse(raw) as Partial<PensumProgress>;
    const courses: Record<string, TakenCourse> = {};
    for (const [key, c] of Object.entries(data.courses ?? {})) {
      if (!SLOT_KEYS.has(key) || !c || !Number.isInteger(c.period) || c.period < 1) continue;
      const grade = typeof c.grade === "number" && isValidGrade(c.grade) ? c.grade : null;
      courses[key] = { period: c.period, grade, ...(c.name ? { name: String(c.name) } : {}) };
    }
    const route = ROUTE_IDS.includes(data.route as string) ? (data.route as string) : "general";
    return { route, courses };
  } catch {
    return EMPTY_PROGRESS;
  }
}

export function isValidGrade(n: number) {
  return Number.isFinite(n) && n >= MIN_GRADE && n <= MAX_GRADE;
}

/** "3,5" o "3.5" → 3.5; vacío o fuera de escala → null. */
export function parseGrade(text: string): number | null {
  const t = text.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return isValidGrade(n) ? n : null;
}

export const formatAvg = (n: number | null) => (n === null ? "—" : n.toFixed(2));

interface Graded {
  credits: number;
  grade: number;
}

/** Promedio ponderado por créditos; null si no hay notas. */
export function weightedAverage(items: Graded[]): number | null {
  const credits = items.reduce((s, i) => s + i.credits, 0);
  if (credits === 0) return null;
  return items.reduce((s, i) => s + i.grade * i.credits, 0) / credits;
}

export interface TakenRow {
  slot: PensumSlot;
  course: TakenCourse;
}

export function takenRows(progress: PensumProgress): TakenRow[] {
  return PENSUM_SLOTS.filter((s) => progress.courses[s.key]).map((slot) => ({
    slot,
    course: progress.courses[slot.key],
  }));
}

const graded = (rows: TakenRow[]): Graded[] =>
  rows
    .filter((r) => r.course.grade !== null)
    .map((r) => ({ credits: r.slot.credits, grade: r.course.grade as number }));

export interface PeriodSummary {
  period: number;
  rows: TakenRow[];
  average: number | null;
  credits: number;
  /** Créditos con nota ≥ 3.0. */
  approvedCredits: number;
  inProgress: number;
}

export interface Summary {
  average: number | null;
  approvedCredits: number;
  failedCredits: number;
  inProgressCredits: number;
  periods: PeriodSummary[];
}

export function summarize(progress: PensumProgress): Summary {
  const rows = takenRows(progress);
  const byPeriod = new Map<number, TakenRow[]>();
  for (const r of rows) byPeriod.set(r.course.period, [...(byPeriod.get(r.course.period) ?? []), r]);

  const credits = (rs: TakenRow[], test: (g: number | null) => boolean) =>
    rs.filter((r) => test(r.course.grade)).reduce((s, r) => s + r.slot.credits, 0);
  const passed = (g: number | null) => g !== null && g >= PASSING_GRADE;

  const periods = [...byPeriod.entries()]
    .sort(([a], [b]) => a - b)
    .map(([period, rs]) => ({
      period,
      rows: rs,
      average: weightedAverage(graded(rs)),
      credits: rs.reduce((s, r) => s + r.slot.credits, 0),
      approvedCredits: credits(rs, passed),
      inProgress: rs.filter((r) => r.course.grade === null).length,
    }));

  return {
    average: weightedAverage(graded(rows)),
    approvedCredits: credits(rows, passed),
    failedCredits: credits(rows, (g) => g !== null && g < PASSING_GRADE),
    inProgressCredits: credits(rows, (g) => g === null),
    periods,
  };
}

/**
 * Promedio que necesitas en `pendingCredits` créditos para que el acumulado
 * llegue a `target`. Puede salir < 0 (ya lo tienes) o > 5 (imposible).
 */
export function requiredAverage(
  current: { average: number | null; credits: number },
  pendingCredits: number,
  target: number
): number | null {
  if (pendingCredits <= 0) return null;
  const sum = (current.average ?? 0) * current.credits;
  return (target * (current.credits + pendingCredits) - sum) / pendingCredits;
}

/** Créditos con nota (los que entran al promedio). */
export function gradedCredits(progress: PensumProgress) {
  return graded(takenRows(progress)).reduce((s, g) => s + g.credits, 0);
}
