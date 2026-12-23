import { addDays, dueOn, type Phase, type ScheduleMed } from "./schedule";

/**
 * Lleva una fase guardada con el formato viejo ({days, every, times}) al nuevo
 * (con `freq` y `unit`) sin cambiar lo que programa.
 */
export function normalizeLegacyPhase(p: Phase): Phase {
  return {
    ...p,
    freq: p.freq ?? { kind: "interval", every: Math.max(1, p.every) },
    unit: p.unit ?? "days",
  };
}

export function normalizeLegacyPhases(phases: Phase[]): Phase[] {
  return phases.map(normalizeLegacyPhase);
}

/** ¿Programan exactamente lo mismo las dos versiones durante `span` días desde `from`? */
export function sameSchedule(a: ScheduleMed, b: ScheduleMed, from: string, span = 400): boolean {
  for (let i = 0; i < span; i++) {
    const d = addDays(from, i);
    const x = dueOn(a, d)?.times.join(",") ?? "";
    const y = dueOn(b, d)?.times.join(",") ?? "";
    if (x !== y) return false;
  }
  return true;
}
