import { describe, expect, it } from "vitest";
import { dueOn, endDate, type Phase, type ScheduleMed } from "@/components/modules/medications/schedule";

const phases: Phase[] = [
  { days: 3, every: 1, times: ["08:00", "20:00"] },
  { days: 10, every: 1, times: ["08:00"] },
  { days: 20, every: 2, times: ["09:00"] },
];
const med: ScheduleMed = { startDate: "2026-01-01", repeat: false, active: true, phases };

describe("medication schedule", () => {
  it("fase 1: dos tomas diarias", () => {
    expect(dueOn(med, "2026-01-03")?.times).toEqual(["08:00", "20:00"]);
  });
  it("fase 2 empieza el día 4", () => {
    const d = dueOn(med, "2026-01-04");
    expect(d?.phaseIndex).toBe(1);
    expect(d?.times).toEqual(["08:00"]);
  });
  it("fase 3: un día sí, uno no", () => {
    expect(dueOn(med, "2026-01-14")?.phaseIndex).toBe(2); // día 14 = día 1 de la fase 3
    expect(dueOn(med, "2026-01-15")).toBeNull();
    expect(dueOn(med, "2026-01-16")).not.toBeNull();
  });
  it("antes del inicio y después del fin no toca nada", () => {
    expect(dueOn(med, "2025-12-31")).toBeNull();
    expect(endDate(med)).toBe("2026-02-02");
    expect(dueOn(med, "2026-02-04")).toBeNull();
  });
  it("repeat reinicia el ciclo", () => {
    expect(dueOn({ ...med, repeat: true }, "2026-02-03")?.phaseIndex).toBe(0);
  });
  it("inactivo no toca", () => {
    expect(dueOn({ ...med, active: false }, "2026-01-01")).toBeNull();
  });
});
