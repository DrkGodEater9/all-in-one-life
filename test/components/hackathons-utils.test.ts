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
    const d = hk({ id: 4, name: "D", status: "finalizado", startsAt: "2026-12-05T00:00:00-05:00" });
    expect(sortHackathons([a, c, d, b], NOW).map((h) => h.name)).toEqual(["B", "A", "C", "D"]);
  });
});

import {
  DEFAULT_FILTERS,
  eventProgress,
  filterHackathons,
  hasActiveFilters,
  agenda,
  timelineHackathons,
  urgency,
} from "@/components/modules/hackathons/utils";

describe("filtros de hackatones", () => {
  const list = [
    hk({ id: 1, name: "Datatón WiDS", status: "aun_no_abre", platform: "Kaggle", modality: "online", startsAt: "2027-01-28" }),
    hk({ id: 2, name: "DeveloperWeek", status: "inscrito", applied: true, platform: "Devpost", modality: "hibrida", pending: ["crear equipo"], startsAt: "2027-01-25T10:00:00-08:00" }),
    hk({ id: 3, name: "Viejo", status: "finalizado", platform: "Devpost", modality: "online" }),
  ];
  const f = (o: object) => filterHackathons(list, { ...DEFAULT_FILTERS, ...o }, NOW).map((h) => h.id);

  it("por defecto oculta los archivados", () => expect(f({})).toEqual([2, 1]));
  it("'all' los incluye y un estado concreto filtra", () => {
    expect(f({ status: "all" })).toHaveLength(3);
    expect(f({ status: "finalizado" })).toEqual([3]);
  });
  it("filtra por modalidad, plataforma, inscritos y pendientes", () => {
    expect(f({ modality: "hibrida" })).toEqual([2]);
    expect(f({ platform: "Kaggle" })).toEqual([1]);
    expect(f({ onlyApplied: true })).toEqual([2]);
    expect(f({ onlyPending: true })).toEqual([2]);
  });
  it("busca sin tildes ni mayúsculas, por varias palabras y en pendientes", () => {
    expect(f({ search: "dataton wids" })).toEqual([1]);
    expect(f({ search: "EQUIPO" })).toEqual([2]);
    expect(f({ search: "nada de esto" })).toEqual([]);
  });
  it("ordena por nombre y por inicio", () => {
    expect(f({ sort: "name", status: "all" })).toEqual([1, 2, 3]);
    expect(f({ sort: "start" })).toEqual([2, 1]);
  });
  it("detecta cuándo hay filtros activos", () => {
    expect(hasActiveFilters(DEFAULT_FILTERS)).toBe(false);
    expect(hasActiveFilters({ ...DEFAULT_FILTERS, search: "x" })).toBe(true);
  });
});

describe("progreso y agenda", () => {
  it("calcula día y porcentaje solo mientras el evento está en marcha", () => {
    const h = hk({ startsAt: "2026-12-01T00:00:00-05:00", endsAt: "2026-12-11T00:00:00-05:00" });
    const p = eventProgress(h, NOW);
    expect(p).toMatchObject({ day: 4, totalDays: 11, percent: 36 });
    expect(eventProgress(hk({ startsAt: "2027-01-01", endsAt: "2027-02-01" }), NOW)).toBeNull();
    expect(eventProgress(hk({ status: "finalizado", startsAt: "2026-12-01", endsAt: "2026-12-11" }), NOW)).toBeNull();
  });
  it("clasifica la urgencia", () => {
    expect([urgency(0), urgency(5), urgency(30)]).toEqual(["today", "soon", "later"]);
  });
  it("la agenda junta hitos futuros de todos en orden", () => {
    const a = hk({ id: 1, name: "A", startsAt: "2027-01-10", endsAt: "2026-01-01" });
    const b = hk({ id: 2, name: "B", signupClosesAt: "2026-12-20" });
    const names = (when: "upcoming" | "past") =>
      agenda([a, b], when, NOW).map((x) => `${x.hackathon.name}:${x.label}`);
    expect(names("upcoming")).toEqual(["B:Cierra inscripción", "A:Inicio"]);
    expect(names("past")).toEqual(["A:Fin"]);
  });
  it("las fechas pasadas van de la más reciente a la más antigua, con resultados", () => {
    const h = hk({ name: "F", status: "finalizado", startsAt: "2026-10-01", resultsAt: "2026-11-01" });
    expect(agenda([h], "past", NOW).map((x) => x.label)).toEqual(["Resultados", "Inicio"]);
  });
  it("la cronología incluye finalizados por defecto, pero no descartados", () => {
    const list = [hk({ id: 1, name: "A" }), hk({ id: 2, name: "F", status: "finalizado" }), hk({ id: 3, name: "D", status: "descartado" })];
    const ids = (status: "active" | "descartado") =>
      timelineHackathons(list, { ...DEFAULT_FILTERS, status }, NOW).map((h) => h.id).sort();
    expect(ids("active")).toEqual([1, 2]);
    expect(ids("descartado")).toEqual([3]);
  });
});

import { formatSpan, relativeDays, spanTo } from "@/components/modules/hackathons/utils";

describe("meses y días", () => {
  it("separa meses y días de calendario", () => {
    expect(spanTo("2027-01-25T10:00:00-08:00", NOW)).toEqual({ months: 1, days: 21, past: false });
    expect(spanTo("2027-02-04T00:00:00-05:00", NOW)).toEqual({ months: 2, days: 0, past: false });
    expect(spanTo("2026-12-31T00:00:00-05:00", NOW)).toEqual({ months: 0, days: 27, past: false });
    expect(spanTo("2026-10-04T00:00:00-05:00", NOW)).toMatchObject({ months: 2, days: 0, past: true });
  });
  it("formatea con singular/plural y une con 'y'", () => {
    expect(formatSpan({ months: 1, days: 21, past: false })).toBe("1 mes y 21 días");
    expect(formatSpan({ months: 3, days: 0, past: false })).toBe("3 meses");
    expect(formatSpan({ months: 0, days: 1, past: false })).toBe("1 día");
  });
  it("relativeDays usa meses y días", () => {
    expect(relativeDays("2027-01-25T10:00:00-08:00", NOW)).toBe("en 1 mes y 21 días");
    expect(relativeDays("2026-12-04T20:00:00-05:00", NOW)).toBe("hoy");
    expect(relativeDays("2026-12-05T00:00:00-05:00", NOW)).toBe("mañana");
    expect(relativeDays("2026-10-04T00:00:00-05:00", NOW)).toBe("hace 2 meses");
  });
});
