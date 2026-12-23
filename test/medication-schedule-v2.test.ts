import { describe, expect, it } from "vitest";
import {
  courseState,
  dueOn,
  effectivePhases,
  endDate,
  nextDose,
  phaseAt,
  resolveSlots,
  resolveStarts,
  withResolvedStart,
  type DepMed,
  type Phase,
  type ScheduleMed,
} from "@/components/modules/medications/schedule";
import { estimateSupply, prescriptionAlerts, supplyAlert } from "@/components/modules/medications/alerts";

const base = (phases: Phase[], extra: Partial<ScheduleMed> = {}): ScheduleMed => ({
  startDate: "2026-01-05", // lunes
  repeat: false,
  active: true,
  phases,
  ...extra,
});
const ph = (p: Partial<Phase>): Phase => ({ days: 28, every: 1, times: ["20:00"], ...p });

describe("sin fecha: se configura por días y se inicia después", () => {
  const m = base([ph({ days: 30 })], { startDate: null });
  it("sin iniciar no toca nada y su estado es 'sin iniciar'", () => {
    expect(dueOn(m, "2026-01-05")).toBeNull();
    expect(phaseAt(m, "2026-01-05")).toBeNull();
    expect(endDate(m)).toBeNull();
    expect(courseState(m, "2026-01-05")).toBe("notStarted");
  });
  it("30 días dura 30 días desde que se inicia", () => {
    const started = { ...m, startDate: "2026-02-01" };
    expect(endDate(started)).toBe("2026-03-02");
    expect(dueOn(started, "2026-03-02")).not.toBeNull();
    expect(dueOn(started, "2026-03-03")).toBeNull();
  });
  it("al iniciar a las 15:00 el día 1 solo cuentan las tomas desde esa hora", () => {
    const s = base([ph({ days: 3, times: ["08:00", "20:00"] })], { startTime: "15:00" });
    expect(dueOn(s, "2026-01-05")?.times).toEqual(["20:00"]);
    expect(dueOn(s, "2026-01-06")?.times).toEqual(["08:00", "20:00"]);
    expect(dueOn(base([ph({ times: ["08:00"] })], { startTime: "15:00" }), "2026-01-05")).toBeNull();
  });
});

describe("frecuencia por días de la semana", () => {
  it("lunes, miércoles y viernes", () => {
    const m = base([ph({ freq: { kind: "weekdays", days: [1, 3, 5] } })]);
    const hits = ["2026-01-05", "2026-01-06", "2026-01-07", "2026-01-08", "2026-01-09", "2026-01-10", "2026-01-11"].map(
      (d) => Boolean(dueOn(m, d))
    );
    expect(hits).toEqual([true, false, true, false, true, false, false]);
  });
  it("3 noches por semana nunca quedan seguidas, ni de domingo a lunes", () => {
    const m = base([ph({ days: 70, freq: { kind: "perWeek", n: 3 } })]);
    const days: number[] = [];
    for (let i = 0; i < 70; i++) {
      const d = new Date(Date.UTC(2026, 0, 5 + i)).toISOString().slice(0, 10);
      if (dueOn(m, d)) days.push(i);
    }
    expect(days.length).toBe(30);
    for (let i = 1; i < days.length; i++) expect(days[i] - days[i - 1]).toBeGreaterThan(1);
  });
  it("sin freq usa `every` (compatibilidad con lo ya guardado)", () => {
    const m = base([ph({ every: 2 })]);
    expect(dueOn(m, "2026-01-05")).not.toBeNull();
    expect(dueOn(m, "2026-01-06")).toBeNull();
    expect(dueOn(m, "2026-01-07")).not.toBeNull();
  });
});

describe("próxima toma", () => {
  const alt = base([ph({ days: 20, every: 2, times: ["09:00", "21:00"] })]);
  it("días alternos", () => {
    expect(nextDose(alt, { date: "2026-01-05", time: "09:00" })).toEqual({ date: "2026-01-05", time: "21:00" });
    expect(nextDose(alt, { date: "2026-01-05", time: "21:00" })).toEqual({ date: "2026-01-07", time: "09:00" });
  });
  it("días de la semana", () => {
    const m = base([ph({ freq: { kind: "weekdays", days: [2, 6] } })]);
    expect(nextDose(m, { date: "2026-01-05", time: "00:00" })).toEqual({ date: "2026-01-06", time: "20:00" });
    expect(nextDose(m, { date: "2026-01-06", time: "20:00" })).toEqual({ date: "2026-01-10", time: "20:00" });
  });
  it("cambio de fase", () => {
    const m = base([ph({ days: 2, times: ["08:00"] }), ph({ days: 5, every: 2, times: ["22:00"] })]);
    expect(nextDose(m, { date: "2026-01-06", time: "08:00" })).toEqual({ date: "2026-01-07", time: "22:00" });
    expect(dueOn(m, "2026-01-07")?.phaseIndex).toBe(1);
  });
  it("termina la pauta: no hay próxima", () => {
    expect(nextDose(base([ph({ days: 1 })]), { date: "2026-01-05", time: "20:00" })).toBeNull();
  });
});

describe("fases: duración y recálculo", () => {
  it("'hasta el control' se ajusta solo según cuándo empiece", () => {
    const phases = [ph({ days: 10 }), ph({ days: 30, unit: "control", controlDate: "2026-02-04" })];
    expect(effectivePhases({ startDate: "2026-01-05", phases })[1].days).toBe(20);
    expect(effectivePhases({ startDate: "2026-01-10", phases })[1].days).toBe(15);
    expect(endDate(base(phases))).toBe("2026-02-03");
  });
  it("si una fase cambia de duración, las siguientes se corren", () => {
    const a = base([ph({ days: 5 }), ph({ days: 5, times: ["10:00"] })]);
    const b = base([ph({ days: 8 }), ph({ days: 5, times: ["10:00"] })]);
    expect(dueOn(a, "2026-01-10")?.phaseIndex).toBe(1);
    expect(dueOn(b, "2026-01-10")?.phaseIndex).toBe(0);
    expect(dueOn(b, "2026-01-13")?.phaseIndex).toBe(1);
  });
  it("pausa temporal: no toca hasta esa fecha", () => {
    const m = base([ph({ days: 30 })], { pausedUntil: "2026-01-08" });
    expect(dueOn(m, "2026-01-08")).toBeNull();
    expect(dueOn(m, "2026-01-09")).not.toBeNull();
    expect(courseState(m, "2026-01-07")).toBe("paused");
  });
});

describe("dependencias: empieza cuando otro llegue a una fase", () => {
  const dai: DepMed = {
    id: 4,
    ...base([ph({ days: 15 }), ph({ days: 15 }), ph({ days: 15, every: 2 })], { startDate: "2026-12-22" }),
  };
  const taz = (startAfter: DepMed["startAfter"]): DepMed => ({
    id: 5,
    ...base([ph({ days: null, every: 2 })], { startDate: null }),
    startAfter,
  });

  it("B entra el día que A llega a su fase 3", () => {
    const r = resolveStarts([dai, taz({ medicationId: 4, phase: 2 })]).get(5)!;
    expect(r.start).toBe("2027-01-21");
    expect(dueOn(withResolvedStart(taz({ medicationId: 4, phase: 2 }), r), "2027-01-21")).not.toBeNull();
    expect(dueOn(withResolvedStart(taz({ medicationId: 4, phase: 2 }), r), "2027-01-20")).toBeNull();
  });
  it("cuando el otro termine del todo", () => {
    const r = resolveStarts([{ ...dai, phases: [ph({ days: 10 })] }, taz({ medicationId: 4, phase: null })]).get(5)!;
    expect(r.start).toBe("2027-01-01");
  });
  it("si el otro no se ha iniciado, espera", () => {
    const r = resolveStarts([{ ...dai, startDate: null }, taz({ medicationId: 4, phase: 2 })]).get(5)!;
    expect(r).toMatchObject({ start: null, error: "waiting" });
  });
  it("detecta ciclos, fases que no existen y dependencias rotas", () => {
    const a: DepMed = { ...dai, id: 1, startDate: null, startAfter: { medicationId: 2, phase: null } };
    const b: DepMed = { ...taz({ medicationId: 1, phase: null }), id: 2 };
    expect(resolveStarts([a, b]).get(1)?.error).toBe("cycle");
    expect(resolveStarts([dai, taz({ medicationId: 4, phase: 9 })]).get(5)?.error).toBe("unreachable");
    expect(resolveStarts([taz({ medicationId: 99, phase: 0 })]).get(5)?.error).toBe("missing");
    expect(resolveStarts([{ ...dai, phases: [ph({ days: null })] }, taz({ medicationId: 4, phase: null })]).get(5)?.error).toBe("never");
  });
});

describe("horas flexibles", () => {
  const moments = { wake: "07:00", breakfast: "08:00", lunch: "13:00", dinner: "19:00", bed: "22:30" };
  it("momentos del día", () => {
    expect(
      resolveSlots([{ kind: "moment", moment: "breakfast" }, { kind: "moment", moment: "bed" }], moments)
    ).toEqual(["08:00", "22:30"]);
  });
  it("X horas después de otra toma", () => {
    expect(resolveSlots([{ kind: "fixed", time: "08:00" }, { kind: "after", hours: 8, ref: 0 }], moments)).toEqual([
      "08:00",
      "16:00",
    ]);
    // pasada la medianoche no cabe en el mismo día
    expect(resolveSlots([{ kind: "fixed", time: "20:00" }, { kind: "after", hours: 6, ref: 0 }], moments)).toEqual(["20:00"]);
  });
  it("N veces al día repartidas entre despertar y dormir", () => {
    expect(resolveSlots([{ kind: "perDay", count: 3 }], moments)).toEqual(["07:00", "14:45", "22:30"]);
  });
  it("las horas por momento se recalculan con los ajustes", () => {
    const m = base([ph({ times: ["08:00"], slots: [{ kind: "moment", moment: "breakfast" }] })]);
    expect(dueOn(m, "2026-01-05", { moments: { breakfast: "06:30" } })?.times).toEqual(["06:30"]);
  });
});

describe("alertas", () => {
  const rx = { id: 1, doctor: "Dr. Ejemplo", issuedDate: "2026-01-01", validDays: 60 };
  it("fórmula por vencer y vencida", () => {
    expect(prescriptionAlerts(rx, "2026-02-20")).toEqual([]);
    expect(prescriptionAlerts(rx, "2026-02-27")[0]).toMatchObject({ kind: "prescriptionExpiring" });
    expect(prescriptionAlerts(rx, "2026-03-10")[0]).toMatchObject({ kind: "prescriptionExpired", severity: "danger" });
  });
  it("control próximo", () => {
    expect(prescriptionAlerts({ ...rx, controlDate: "2026-01-20" }, "2026-01-15")[0]).toMatchObject({ kind: "controlSoon" });
  });
  it("tubo por acabarse según lo programado", () => {
    const m = base([ph({ days: null, times: ["08:00", "20:00"] })]);
    const est = estimateSupply(m, 30, 1, "2026-01-14"); // 10 días × 2 = 20 gastadas
    expect(est?.used).toBe(20);
    expect(est?.remaining).toBe(10);
    expect(supplyAlert("Crema", 1, est)).toMatchObject({ kind: "runningOut", severity: "warning" });
    expect(supplyAlert("Crema", 1, estimateSupply(m, 500, 1, "2026-01-14"))).toBeNull();
    expect(supplyAlert("Crema", 1, estimateSupply(m, 10, 1, "2026-01-14"))).toMatchObject({ severity: "danger" });
  });
});
