import { describe, expect, it } from "vitest";
import type { Hackathon } from "@/components/modules/hackathons/types";
import {
  daysUntil,
  formatInstant,
  fromLocalInput,
  nextMilestone,
  sortHackathons,
  toLocalInput,
} from "@/components/modules/hackathons/utils";

const NOW = new Date("2026-12-04T15:00:00-05:00");
const base = { status: "inscrito", pending: [] } as unknown as Hackathon;
const hk = (o: Partial<Hackathon>) =>
  ({
    ...base,
    signupOpensAt: null,
    signupClosesAt: null,
    startsAt: null,
    endsAt: null,
    submissionDueAt: null,
    finalsStartsAt: null,
    finalsEndsAt: null,
    ...o,
  }) as Hackathon;

describe("utilidades de hackatones", () => {
  it("convierte entre datetime-local y ISO en hora de Bogotá", () => {
    expect(fromLocalInput("2026-12-12T13:00")).toBe("2026-12-12T13:00:00-05:00");
    expect(toLocalInput("2026-12-12T18:00:00.000Z")).toBe("2026-12-12T13:00");
    expect(fromLocalInput("")).toBeNull();
  });

  it("formatea sin hora cuando es medianoche de Bogotá", () => {
    expect(formatInstant("2027-02-15T05:00:00.000Z")).not.toMatch(/:/);
    expect(formatInstant("2026-12-12T18:00:00.000Z")).toMatch(/13:00/);
    expect(formatInstant(null)).toBe("—");
  });

  it("cuenta días en calendario de Bogotá", () => {
    expect(daysUntil("2026-12-05T00:00:00-05:00", NOW)).toBe(1);
    expect(daysUntil("2026-12-04T23:00:00-05:00", NOW)).toBe(0);
    expect(daysUntil("2026-12-03T10:00:00-05:00", NOW)).toBe(-1);
  });

  it("elige el próximo hito futuro e ignora los pasados", () => {
    const h = hk({ signupOpensAt: "2026-11-01", startsAt: "2026-12-12T13:00:00-05:00", endsAt: "2026-12-19T23:59:00-08:00" });
    expect(nextMilestone(h, NOW)?.label).toBe("Inicio");
    expect(nextMilestone(hk({ startsAt: "2026-01-01" }), NOW)).toBeNull();
  });

  it("ordena activos por próximo hito, sin fecha después y archivados al final", () => {
    const a = hk({ id: 1, name: "A", startsAt: "2027-01-25T10:00:00-08:00" });
    const b = hk({ id: 2, name: "B", startsAt: "2026-12-12T13:00:00-05:00" });
    const c = hk({ id: 3, name: "C" });
    const d = hk({ id: 4, name: "D", status: "finalizado", startsAt: "2026-12-05" });
    expect(sortHackathons([a, c, d, b], NOW).map((h) => h.name)).toEqual(["B", "A", "C", "D"]);
  });
});
