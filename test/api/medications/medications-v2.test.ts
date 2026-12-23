// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { POST as CREATE } from "@/app/api/medications/route";
import { PATCH as PATCH_ONE } from "@/app/api/medications/[id]/route";
import { GET as TODAY } from "@/app/api/medications/today/route";
import { POST as LOG } from "@/app/api/medications/[id]/logs/route";
import { GET as SETTINGS, PUT as PUT_SETTINGS } from "@/app/api/medications/settings/route";
import { GET as HISTORY } from "@/app/api/medications/history/route";
import { POST as IMPORT } from "@/app/api/medications/import/route";
import { POST as CREATE_RX } from "@/app/api/medications/prescriptions/route";
import { prismaMock } from "../../mocks/prisma";
import { callRoute, get, makeRequest, post } from "../../helpers/route";

const phase = { days: 30, every: 1, times: ["08:00"] };
const med = {
  id: 1,
  userId: "u1",
  name: "Medicamento C",
  dose: null,
  form: "capsula",
  color: "blue",
  startDate: null as string | null,
  startTime: null,
  startAfter: null,
  pausedUntil: null,
  repeat: false,
  active: true,
  instructions: null,
  notes: null,
  doseUnit: null,
  bodyZone: null,
  alternateWith: null,
  warnings: ["prohibido licor"],
  quantity: null,
  perDose: null,
  prescriptionId: null,
  phases: [phase],
};

beforeEach(() => {
  prismaMock.prescription.findMany.mockResolvedValue([]);
  prismaMock.medicationSettings.findFirst.mockResolvedValue(null);
});

describe("sin fecha de inicio", () => {
  it("se puede crear sin startDate (queda sin iniciar)", async () => {
    prismaMock.medication.create.mockResolvedValue(med);
    const r = await post(CREATE, "/api/medications", { name: "Medicamento C", phases: [phase] });
    expect(r.status).toBe(201);
    expect(prismaMock.medication.create.mock.calls[0][0].data.startDate).toBeNull();
  });

  it("'Iniciar ahora' = PATCH con la fecha y hora de hoy", async () => {
    prismaMock.medication.findUnique.mockResolvedValue(med);
    prismaMock.medication.update.mockResolvedValue({ ...med, startDate: "2026-01-02" });
    const r = await callRoute(
      PATCH_ONE,
      makeRequest("/api/medications/1", { method: "PATCH", body: { startDate: "2026-01-02", startTime: "15:30", startAfter: null } }),
      { id: "1" }
    );
    expect(r.status).toBe(200);
    expect(prismaMock.medication.update.mock.calls[0][0].data).toMatchObject({ startDate: "2026-01-02", startTime: "15:30" });
  });

  it("'Hoy' lista los sin iniciar con su botón y no les pone tomas", async () => {
    prismaMock.medication.findMany.mockResolvedValue([med]);
    prismaMock.medicationLog.findMany.mockResolvedValue([]);
    const { body } = await get(TODAY, "/api/medications/today?date=2026-01-02");
    expect(body.doses).toEqual([]);
    expect(body.notStarted).toEqual([expect.objectContaining({ medicationId: 1 })]);
  });
});

describe("validaciones en español", () => {
  it.each([
    ["días de la semana vacíos", { phases: [{ ...phase, freq: { kind: "weekdays", days: [] } }] }],
    ["4 veces por semana sin días seguidos", { phases: [{ ...phase, freq: { kind: "perWeek", n: 4 } }] }],
    ["hasta el control sin fecha", { phases: [{ ...phase, unit: "control" }] }],
    ["hora después de una toma que viene después", { phases: [{ ...phase, slots: [{ kind: "after", hours: 4, ref: 0 }] }] }],
    ["cantidad por toma 0", { perDose: 0 }],
    ["aviso vacío", { warnings: [""] }],
  ])("400: %s", async (_n, extra) => {
    expect((await post(CREATE, "/api/medications", { name: "X", phases: [phase], ...extra })).status).toBe(400);
  });

  it("acepta días de la semana, 3 por semana, horas flexibles y tipos nuevos", async () => {
    prismaMock.medication.create.mockResolvedValue(med);
    const r = await post(CREATE, "/api/medications", {
      name: "Champú de prueba",
      form: "champu",
      doseUnit: "lavado",
      bodyZone: "cuero cabelludo",
      alternateWith: "Dove",
      phases: [
        { days: 28, every: 1, times: ["08:00"], freq: { kind: "weekdays", days: [5, 1, 3, 1] }, unit: "weeks" },
        { days: 14, every: 1, times: [], freq: { kind: "perWeek", n: 3 }, slots: [{ kind: "moment", moment: "bed" }, { kind: "perDay", count: 3 }] },
      ],
    });
    expect(r.status).toBe(201);
    expect(prismaMock.medication.create.mock.calls[0][0].data.phases[0].freq.days).toEqual([1, 3, 5]);
  });

  it("dependencia: no puede esperarse a sí mismo ni a uno que no existe", async () => {
    prismaMock.medication.findUnique.mockResolvedValue(med);
    prismaMock.medication.findMany.mockResolvedValue([med]);
    const self = await callRoute(PATCH_ONE, makeRequest("/api/medications/1", { method: "PATCH", body: { startAfter: { medicationId: 1, phase: null } } }), { id: "1" });
    expect(self.status).toBe(400);
    const missing = await callRoute(PATCH_ONE, makeRequest("/api/medications/1", { method: "PATCH", body: { startAfter: { medicationId: 9, phase: null } } }), { id: "1" });
    expect(missing.status).toBe(400);
  });

  it("dependencia: rechaza ciclos y fases que no existen", async () => {
    const a = { ...med, id: 1, startAfter: { medicationId: 2, phase: null } };
    const b = { ...med, id: 2, name: "B" };
    prismaMock.medication.findUnique.mockResolvedValue(b);
    prismaMock.medication.findMany.mockResolvedValue([a, b]);
    const cycle = await callRoute(PATCH_ONE, makeRequest("/api/medications/2", { method: "PATCH", body: { startAfter: { medicationId: 1, phase: null } } }), { id: "2" });
    expect(cycle.status).toBe(400);
    const phaseOut = await callRoute(PATCH_ONE, makeRequest("/api/medications/2", { method: "PATCH", body: { startAfter: { medicationId: 1, phase: 5 } } }), { id: "2" });
    expect(phaseOut.status).toBe(400);
  });
});

describe("tomas: hora real y posponer", () => {
  const started = { ...med, startDate: "2026-01-01" };
  beforeEach(() => {
    prismaMock.medication.findUnique.mockResolvedValue(started);
    prismaMock.medication.findMany.mockResolvedValue([started]);
    prismaMock.medicationLog.upsert.mockResolvedValue({ id: 1 });
  });
  const log = (b: unknown) => post(LOG, "/api/medications/1/logs", b, { id: "1" });

  it("guarda la hora real en que se tomó", async () => {
    expect((await log({ date: "2026-01-02", time: "08:00", actualTime: "08:17" })).status).toBe(200);
    expect(prismaMock.medicationLog.upsert.mock.calls[0][0].create).toMatchObject({ status: "taken", actualTime: "08:17" });
  });
  it("posponer exige hasta qué hora y la guarda", async () => {
    expect((await log({ date: "2026-01-02", time: "08:00", status: "snoozed" })).status).toBe(400);
    expect((await log({ date: "2026-01-02", time: "08:00", status: "snoozed", snoozedUntil: "08:10" })).status).toBe(200);
    expect(prismaMock.medicationLog.upsert.mock.calls[0][0].create).toMatchObject({ status: "snoozed", snoozedUntil: "08:10", actualTime: null });
  });
});

describe("ajustes, fórmulas, historial e importación", () => {
  it("ajustes: valores por defecto, parcial y validación", async () => {
    const r = await get(SETTINGS, "/api/medications/settings");
    expect(r.body.moments.breakfast).toBe("08:00");
    expect(r.body.snoozeMinutes).toBe(10);
    prismaMock.medicationSettings.create.mockResolvedValue({});
    const put = (b: unknown) => callRoute(PUT_SETTINGS, makeRequest("/api/medications/settings", { method: "PUT", body: b }));
    expect((await put({ moments: { breakfast: "07:30" }, snoozeMinutes: 15 })).status).toBe(200);
    expect((await put({})).status).toBe(400);
    expect((await put({ moments: { wake: "23:00", bed: "06:00" } })).status).toBe(400);
    expect((await put({ moments: { lunch: "25:00" } })).status).toBe(400);
  });

  it("fórmula: crea con vigencia de 60 días por defecto y valida fechas", async () => {
    prismaMock.prescription.create.mockResolvedValue({ id: 1 });
    expect((await post(CREATE_RX, "/api/medications/prescriptions", { doctor: "Dr. Ejemplo", issuedDate: "2026-01-02", controlDate: "2026-03-01" })).status).toBe(201);
    expect(prismaMock.prescription.create.mock.calls[0][0].data.validDays).toBe(60);
    expect((await post(CREATE_RX, "/api/medications/prescriptions", { issuedDate: "2026-13-02" })).status).toBe(400);
  });

  it("historial: adherencia por semana", async () => {
    const m = { ...med, startDate: "2026-01-05", phases: [{ days: null, every: 1, times: ["08:00", "20:00"] }] };
    prismaMock.medication.findMany.mockResolvedValue([m]);
    prismaMock.medicationLog.findMany.mockResolvedValue([
      { medicationId: 1, date: "2026-01-05", time: "08:00", status: "taken" },
      { medicationId: 1, date: "2026-01-05", time: "20:00", status: "skipped" },
    ]);
    const r = await get(HISTORY, "/api/medications/history?from=2026-01-05&to=2026-01-11");
    expect(r.status).toBe(200);
    expect(r.body.weeks).toHaveLength(1);
    expect(r.body.weeks[0]).toMatchObject({ expected: 14, taken: 1, skipped: 1, pct: 7 });
    expect((await get(HISTORY, "/api/medications/history?from=2026-01-05&to=2026-12-31")).status).toBe(400);
  });

  it("importar crea fórmulas y medicamentos, y reconecta dependencias", async () => {
    prismaMock.prescription.create.mockResolvedValue({ id: 50 });
    prismaMock.medication.create.mockResolvedValueOnce({ id: 100 }).mockResolvedValueOnce({ id: 101 });
    prismaMock.medication.update.mockResolvedValue({});
    const r = await post(IMPORT, "/api/medications/import?reset=1", {
      version: 1,
      prescriptions: [{ ref: 7, issuedDate: "2026-01-02" }],
      medications: [
        { ref: 4, name: "Medicamento A", startDate: "2026-12-22", prescriptionRef: 7, phases: [phase] },
        { ref: 5, name: "Medicamento B", startAfterRef: 4, startAfterPhase: 2, phases: [phase] },
      ],
    });
    expect(r.status).toBe(201);
    expect(prismaMock.medication.create.mock.calls[0][0].data).toMatchObject({ startDate: null, prescriptionId: 50 });
    expect(prismaMock.medication.update.mock.calls[0][0]).toMatchObject({ where: { id: 101 }, data: { startAfter: { medicationId: 100, phase: 2 } } });
    expect((await post(IMPORT, "/api/medications/import", { version: 2, medications: [] })).status).toBe(400);
  });
});
