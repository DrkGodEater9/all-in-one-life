import {
  MAX_GRADE,
  MIN_GRADE,
  PASSING_GRADE,
  PENSUM_SLOTS,
  ROUTE_IDS,
  SLOT_KEYS,
  type PensumSlot,
} from "./catalog";

export const COURSE_STATUSES = ["vista", "cursando", "planeada"] as const;
export type CourseStatus = (typeof COURSE_STATUSES)[number];

export const COURSE_STATUS_LABEL: Record<CourseStatus, string> = {
  vista: "Ya la vi",
  cursando: "La estoy viendo",
  planeada: "Quiero verla",
};

/** Un corte de la materia: peso en % y nota (null = aún no la tienes). */
export interface Cut {
  weight: number;
  grade: number | null;
}

/** Cortes de la Universidad Distrital: 35 / 35 / 30. */
export const DEFAULT_CUTS: Cut[] = [
  { weight: 35, grade: null },
  { weight: 35, grade: null },
  { weight: 30, grade: null },
];

/** Materia marcada en la malla. */
export interface TakenCourse {
  status: CourseStatus;
  /** Semestre (1, 2, 3…) en que la cursaste, la cursas o piensas cursarla. */
  period: number;
  /** Nota definitiva 0.0–5.0; solo en 'vista'. */
  grade: number | null;
  /** Para extrínsecas y electivas: cuál. */
  name?: string;
  cuts: Cut[];
}

export interface PensumProgress {
  route: string;
  courses: Record<string, TakenCourse>;
}

export const EMPTY_PROGRESS: PensumProgress = { route: "general", courses: {} };

/** Donde la primera versión del módulo guardaba todo; se migra a la base y se borra. */
export const STORAGE_KEY = "pensum-sistemas-v1";

/** Lee el formato viejo de localStorage ({ period, grade }) para migrarlo. */
export function parseProgress(raw: string | null): PensumProgress {
  if (!raw) return EMPTY_PROGRESS;
  try {
    const data = JSON.parse(raw) as { route?: string; courses?: Record<string, Partial<TakenCourse>> };
    const courses: Record<string, TakenCourse> = {};
    for (const [key, c] of Object.entries(data.courses ?? {})) {
      if (!SLOT_KEYS.has(key) || !c || !Number.isInteger(c.period) || (c.period as number) < 1) continue;
      const grade = typeof c.grade === "number" && isValidGrade(c.grade) ? c.grade : null;
      courses[key] = {
        status: grade === null ? "cursando" : "vista",
        period: c.period as number,
        grade,
        cuts: [],
        ...(c.name ? { name: String(c.name) } : {}),
      };
    }
    const route = ROUTE_IDS.includes(data.route as string) ? (data.route as string) : "general";
    return { route, courses };
  } catch {
    return EMPTY_PROGRESS;
  }
}

/**
 * Cortes → lo que llevas (puntos ya ganados sobre 5), el promedio de lo
 * calificado y cuánto necesitas en lo que falta para pasar.
 */
export function cutsStatus(cuts: Cut[]) {
  const graded = cuts.filter((c) => c.grade !== null);
  const gradedWeight = graded.reduce((s, c) => s + c.weight, 0);
  const earned = graded.reduce((s, c) => s + (c.grade as number) * (c.weight / 100), 0);
  const missingWeight = cuts.filter((c) => c.grade === null).reduce((s, c) => s + c.weight, 0);
  return {
    earned,
    partialAverage: gradedWeight > 0 ? earned / (gradedWeight / 100) : null,
    complete: cuts.length > 0 && missingWeight === 0,
    neededToPass: missingWeight > 0 ? (PASSING_GRADE - earned) / (missingWeight / 100) : null,
  };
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

/** Materias vistas o en curso (las planeadas no entran a los promedios). */
export function takenRows(progress: PensumProgress): TakenRow[] {
  return rowsWith(progress, (c) => c.status !== "planeada");
}

export function plannedRows(progress: PensumProgress): TakenRow[] {
  return rowsWith(progress, (c) => c.status === "planeada");
}

function rowsWith(progress: PensumProgress, test: (c: TakenCourse) => boolean): TakenRow[] {
  return PENSUM_SLOTS.filter((s) => progress.courses[s.key] && test(progress.courses[s.key])).map((slot) => ({
    slot,
    course: progress.courses[slot.key],
  }));
}

const graded = (rows: TakenRow[]): Graded[] =>
  rows
    .filter((r) => r.course.status === "vista" && r.course.grade !== null)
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

  const credits = (rs: TakenRow[], test: (c: TakenCourse) => boolean) =>
    rs.filter((r) => test(r.course)).reduce((s, r) => s + r.slot.credits, 0);
  const passed = (c: TakenCourse) => c.grade !== null && c.grade >= PASSING_GRADE;

  const periods = [...byPeriod.entries()]
    .sort(([a], [b]) => a - b)
    .map(([period, rs]) => ({
      period,
      rows: rs,
      average: weightedAverage(graded(rs)),
      credits: rs.reduce((s, r) => s + r.slot.credits, 0),
      approvedCredits: credits(rs, passed),
      inProgress: rs.filter((r) => r.course.status === "cursando").length,
    }));

  return {
    average: weightedAverage(graded(rows)),
    approvedCredits: credits(rows, passed),
    failedCredits: credits(rows, (c) => c.grade !== null && c.grade < PASSING_GRADE),
    inProgressCredits: credits(rows, (c) => c.status === "cursando"),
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
