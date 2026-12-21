import type { MedColor, MedForm, Phase } from "./schedule";

export interface Medication {
  id: number;
  name: string;
  dose: string | null;
  form: MedForm;
  color: MedColor;
  startDate: string;
  repeat: boolean;
  active: boolean;
  instructions: string | null;
  notes: string | null;
  phases: Phase[];
  createdAt: string;
  updatedAt: string;
}

export type DoseStatus = "pending" | "taken" | "skipped";

export interface TodayDose {
  medicationId: number;
  name: string;
  form: MedForm;
  color: MedColor;
  dose: string | null;
  instructions: string | null;
  time: string;
  phaseLabel: string | null;
  phaseIndex: number;
  phaseCount: number;
  dayInPhase: number;
  phaseDays: number | null;
  dayOfCourse: number;
  status: DoseStatus;
  /** Marca guardada de una toma que ya no está en la pauta actual. */
  extra: boolean;
}

export interface UpcomingMed {
  medicationId: number;
  name: string;
  color: MedColor;
  nextDate: string;
}

export interface TodayResponse {
  date: string;
  doses: TodayDose[];
  upcoming: UpcomingMed[];
}

export function todayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function errorText(e: unknown) {
  return e instanceof Error && e.message ? e.message : "Inténtalo de nuevo";
}
