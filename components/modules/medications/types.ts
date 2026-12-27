import type { MedAlert } from "./alerts";
import type { MedColor, MedForm, Moments, Phase, StartAfter } from "./schedule";

export interface Medication {
  id: number;
  name: string;
  dose: string | null;
  form: MedForm;
  color: MedColor;
  /** null = sin iniciar (se arranca con "Iniciar ahora") */
  startDate: string | null;
  startTime: string | null;
  startAfter: StartAfter | null;
  pausedUntil: string | null;
  repeat: boolean;
  active: boolean;
  instructions: string | null;
  howToTake: string | null;
  notes: string | null;
  doseUnit: string | null;
  bodyZone: string | null;
  alternateWith: string | null;
  warnings: string[];
  quantity: number | null;
  perDose: number | null;
  prescriptionId: number | null;
  phases: Phase[];
  createdAt: string;
  updatedAt: string;
}

export interface Prescription {
  id: number;
  doctor: string | null;
  center: string | null;
  issuedDate: string;
  validDays: number;
  controlDate: string | null;
  notes: string | null;
  medications?: Array<{ id: number; name: string; color: MedColor }>;
}

export type DoseStatus = "pending" | "taken" | "skipped" | "snoozed";

export interface TodayDose {
  medicationId: number;
  name: string;
  form: MedForm;
  color: MedColor;
  dose: string | null;
  doseUnit: string | null;
  bodyZone: string | null;
  warnings: string[];
  instructions: string | null;
  howToTake: string | null;
  time: string;
  phaseLabel: string | null;
  phaseIndex: number;
  phaseCount: number;
  dayInPhase: number;
  phaseDays: number | null;
  dayOfCourse: number;
  status: DoseStatus;
  /** Hora real en que se tomó */
  actualTime: string | null;
  /** Hasta qué hora se pospuso */
  snoozedUntil: string | null;
  /** Marca guardada de una toma que ya no está en la pauta actual. */
  extra: boolean;
}

export interface UpcomingMed {
  medicationId: number;
  name: string;
  color: MedColor;
  nextDate: string;
}

export interface AlternateUse {
  medicationId: number;
  name: string;
  color: MedColor;
  use: string;
  bodyZone: string | null;
}

export interface NotStartedMed {
  medicationId: number;
  name: string;
  color: MedColor;
  /** Si depende de otro medicamento: por qué todavía no empieza. */
  waiting: string | null;
}

export interface MedSettings {
  moments: Moments;
  snoozeMinutes: number;
  remindersOn: boolean;
}

export interface TodayResponse {
  date: string;
  doses: TodayDose[];
  upcoming: UpcomingMed[];
  alternates: AlternateUse[];
  notStarted: NotStartedMed[];
  alerts: MedAlert[];
  settings: MedSettings;
}

export interface HistoryResponse {
  from: string;
  to: string;
  days: Array<{ date: string; expected: number; taken: number; skipped: number; missed: number }>;
  weeks: Array<{ start: string; expected: number; taken: number; skipped: number; pct: number | null }>;
}

/** Hoy en la zona horaria de la app (America/Bogota), no la del navegador ni UTC. */
export { todayKey } from "@/lib/tz";

export function errorText(e: unknown) {
  return e instanceof Error && e.message ? e.message : "Inténtalo de nuevo";
}
