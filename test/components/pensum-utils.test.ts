import { describe, expect, it } from "vitest";
import { TOTAL_CREDITS, resolveSlot, PENSUM_SLOTS } from "@/components/modules/pensum/catalog";
import {
  parseGrade,
  parseProgress,
  requiredAverage,
  summarize,
  weightedAverage,
} from "@/components/modules/pensum/utils";

describe("pensum utils", () => {
  it("promedio ponderado por créditos", () => {
    expect(weightedAverage([{ credits: 3, grade: 4 }, { credits: 1, grade: 2 }])).toBe(3.5);
    expect(weightedAverage([])).toBeNull();
  });

  it("acepta coma decimal y rechaza notas fuera de escala", () => {
    expect(parseGrade("3,8")).toBe(3.8);
    expect(parseGrade("5.1")).toBeNull();
    expect(parseGrade("")).toBeNull();
  });

  it("resume por semestre: promedio, aprobados, perdidos y en curso", () => {
    const s = summarize({
      route: "general",
      courses: {
        "25941": { status: "vista", period: 1, grade: 4, cuts: [] }, // Cálculo diferencial, 3 cr
        "26130": { status: "vista", period: 1, grade: 2, cuts: [] }, // Discretas, 2 cr
        "7": { status: "cursando", period: 2, grade: null, cuts: [] },
        "9": { status: "planeada", period: 3, grade: null, cuts: [] }, // Cálculo integral, 3 cr
      },
    });
    expect(s.average).toBeCloseTo((4 * 3 + 2 * 2) / 5);
    expect(s.approvedCredits).toBe(3);
    expect(s.failedCredits).toBe(2);
    expect(s.inProgressCredits).toBe(3);
    expect(s.periods.map((p) => [p.period, p.average])).toEqual([
      [1, (4 * 3 + 2 * 2) / 5],
      [2, null],
    ]);
  });

  it("nota necesaria para un acumulado objetivo", () => {
    expect(requiredAverage({ average: 3.5, credits: 30 }, 15, 4)).toBeCloseTo(5);
    expect(requiredAverage({ average: null, credits: 0 }, 17, 3.8)).toBeCloseTo(3.8);
  });

  it("descarta claves que no están en la malla y rutas desconocidas", () => {
    const p = parseProgress(
      JSON.stringify({ route: "x", courses: { nope: { period: 1, grade: 4 }, "2": { period: 1, grade: 9 } } })
    );
    expect(p.route).toBe("general");
    expect(p.courses).toEqual({ "2": { status: "cursando", period: 1, grade: null, cuts: [] } });
  });

  it("la ruta elegida nombra las obligatorias de RF", () => {
    const slot = PENSUM_SLOTS.find((s) => s.key === "rf-ob-1")!;
    expect(resolveSlot(slot, "datos").name).toBe("Estadística multidimensional");
    expect(resolveSlot(slot, "general").name).toBe("Curso obligatorio I RF");
    expect(TOTAL_CREDITS).toBe(151);
  });
});

describe("cortes", () => {
  it("lo que llevas y lo que necesitas para 3.0", async () => {
    const { cutsStatus } = await import("@/components/modules/pensum/utils");
    const s = cutsStatus([
      { weight: 35, grade: 3 },
      { weight: 35, grade: 2 },
      { weight: 30, grade: null },
    ]);
    expect(s.earned).toBeCloseTo(1.75);
    expect(s.partialAverage).toBeCloseTo(2.5);
    expect(s.neededToPass).toBeCloseTo((3 - 1.75) / 0.3);
    expect(s.complete).toBe(false);
  });
});

describe("banco de electivas", () => {
  it("6 grupos con electivas, códigos sin repetir y solo grupos conocidos", async () => {
    const { ELECTIVE_GROUPS, PENSUM_ELECTIVES, electiveFits } = await import(
      "@/components/modules/pensum/catalog"
    );
    expect(ELECTIVE_GROUPS).toHaveLength(6);
    for (const g of ELECTIVE_GROUPS) {
      expect(PENSUM_ELECTIVES.some((e) => e.group === g.id)).toBe(true);
    }
    const codes = PENSUM_ELECTIVES.flatMap((e) => (e.code ? [e.code] : []));
    expect(new Set(codes).size).toBe(codes.length);
    expect(PENSUM_ELECTIVES.filter((e) => e.kind === "electivo")).toHaveLength(34);

    const ml = PENSUM_ELECTIVES.find((e) => e.name === "Machine learning")!;
    expect(electiveFits(ml, "elec-1")).toBe(true);
    expect(electiveFits(ml, "flex-2")).toBe(true);
    expect(electiveFits(ml, "ext-1")).toBe(false);
  });
});
