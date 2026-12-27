// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { GET as LIST, POST as CREATE } from "@/app/api/medications/route";
import { PATCH as PATCH_ONE, DELETE as DELETE_ONE } from "@/app/api/medications/[id]/route";
import { GET as TODAY } from "@/app/api/medications/today/route";
import { POST as LOG, DELETE as UNLOG } from "@/app/api/medications/[id]/logs/route";
import { prismaMock } from "../../mocks/prisma";
import { callRoute, get, makeRequest, post } from "../../helpers/route";

const phases = [
  { days: 3, every: 1, times: ["20:00", "08:00", "08:00"] },
  { days: 6, every: 2, times: ["09:00"] },
];
const med = {
  id: 1,
  userId: "u1",
  name: "Amoxicilina",
  dose: "500 mg",
  form: "capsula",
  color: "blue",
  startDate: "2026-01-01",
  repeat: false,
  active: true,
  instructions: null,
  notes: null,
  phases: [
    { days: 3, every: 1, times: ["08:00", "20:00"] },
    { days: 6, every: 2, times: ["09:00"] },
  ],
};
const body = { name: "Amoxicilina", startDate: "2026-01-01", phases };

describe("crear / editar", () => {
  it("guarda 'cómo se toma' como texto, sin tocar la pauta", async () => {
    prismaMock.medication.create.mockResolvedValue(med);
    await post(CREATE, "/api/medications", { ...body, howToTake: "  3 veces a la semana " });
    const { data } = prismaMock.medication.create.mock.calls[0][0];
    expect(data.howToTake).toBe("3 veces a la semana");
    expect(data.phases.map((p: { every: number }) => p.every)).toEqual([1, 2]);
  });

  it("crea ordenando y quitando horas repetidas", async () => {
    prismaMock.medication.create.mockResolvedValue(med);
    const { status } = await post(CREATE, "/api/medications", body);
    expect(status).toBe(201);
    expect(prismaMock.medication.create.mock.calls[0][0].data.phases[0].times).toEqual(["08:00", "20:00"]);
  });

  it.each([
    ["sin fases", { ...body, phases: [] }],
    ["fase sin fin en medio", { ...body, phases: [{ days: null, every: 1, times: ["08:00"] }, ...phases] }],
    ["fecha inexistente", { ...body, startDate: "2026-02-31" }],
    ["hora inválida", { ...body, phases: [{ days: 1, every: 1, times: ["25:00"] }] }],
    ["nombre vacío", { ...body, name: "  " }],
    ["every 0", { ...body, phases: [{ days: 1, every: 0, times: ["08:00"] }] }],
    ["más de 10 años", { ...body, phases: [{ days: 3000, every: 1, times: [] }, { days: 3000, every: 1, times: [] }] }],
  ])("400: %s", async (_n, b) => {
    expect((await post(CREATE, "/api/medications", b)).status).toBe(400);
  });

  it("acepta una fase de descanso (sin horas) y una última sin fin", async () => {
    prismaMock.medication.create.mockResolvedValue(med);
    const r = await post(CREATE, "/api/medications", {
      ...body,
      phases: [{ days: 2, every: 1, times: [] }, { days: null, every: 1, times: ["08:00"] }],
    });
    expect(r.status).toBe(201);
  });

  it("PATCH 404 si no existe y 400 sin campos", async () => {
    prismaMock.medication.findUnique.mockResolvedValue(null);
    expect((await callRoute(PATCH_ONE, makeRequest("/api/medications/9", { method: "PATCH", body: { active: false } }), { id: "9" })).status).toBe(404);
    expect((await callRoute(PATCH_ONE, makeRequest("/api/medications/1", { method: "PATCH", body: {} }), { id: "1" })).status).toBe(400);
  });

  it("DELETE 404 si no existe", async () => {
    prismaMock.medication.findUnique.mockResolvedValue(null);
    expect((await callRoute(DELETE_ONE, makeRequest("/api/medications/9", { method: "DELETE" }), { id: "9" })).status).toBe(404);
  });

  it("lista sin exponer userId", async () => {
    prismaMock.medication.findMany.mockResolvedValue([med]);
    const { body: out } = await get(LIST, "/api/medications");
    expect(out[0]).not.toHaveProperty("userId");
  });
});

describe("GET /api/medications/today", () => {
  beforeEach(() => {
    prismaMock.prescription.findMany.mockResolvedValue([]);
  });

  it("calcula tomas, estado y marcas huérfanas", async () => {
    prismaMock.medication.findMany.mockResolvedValue([med]);
    prismaMock.medicationLog.findMany.mockResolvedValue([
      { medicationId: 1, date: "2026-01-02", time: "08:00", status: "taken" },
      { medicationId: 1, date: "2026-01-02", time: "13:00", status: "taken" }, // ya no está en la pauta
    ]);
    const { body: out } = await get(TODAY, "/api/medications/today?date=2026-01-02");
    expect(out.doses.map((d: any) => [d.time, d.status, d.extra])).toEqual([
      ["08:00", "taken", false],
      ["13:00", "taken", true],
      ["20:00", "pending", false],
    ]);
  });

  it("día sin tomas (salto de un día sí/uno no) lista la próxima", async () => {
    prismaMock.medication.findMany.mockResolvedValue([med]);
    prismaMock.medicationLog.findMany.mockResolvedValue([]);
    const { body: out } = await get(TODAY, "/api/medications/today?date=2026-01-05");
    expect(out.doses).toEqual([]);
    expect(out.upcoming[0]).toMatchObject({ medicationId: 1, nextDate: "2026-01-06" });
  });

  it("400 con fecha mala; inactivo no aparece", async () => {
    expect((await get(TODAY, "/api/medications/today?date=hoy")).status).toBe(400);
    prismaMock.medication.findMany.mockResolvedValue([{ ...med, active: false }]);
    prismaMock.medicationLog.findMany.mockResolvedValue([]);
    const { body: out } = await get(TODAY, "/api/medications/today?date=2026-01-02");
    expect(out.doses).toEqual([]);
    expect(out.upcoming).toEqual([]);
  });
});

describe("marcar tomas", () => {
  beforeEach(() => {
    prismaMock.medication.findMany.mockImplementation(async () => [await prismaMock.medication.findUnique()].filter(Boolean));
  });
  const log = (b: unknown) => post(LOG, "/api/medications/1/logs", b, { id: "1" });

  it("marca una toma programada", async () => {
    prismaMock.medication.findUnique.mockResolvedValue(med);
    prismaMock.medicationLog.upsert.mockResolvedValue({ id: 1 });
    expect((await log({ date: "2026-01-02", time: "08:00" })).status).toBe(200);
    expect(prismaMock.medicationLog.upsert.mock.calls[0][0].create.status).toBe("taken");
  });

  it("400 si no está programada, si es futura o si el medicamento está inactivo", async () => {
    prismaMock.medication.findUnique.mockResolvedValue(med);
    expect((await log({ date: "2026-01-02", time: "13:00" })).status).toBe(400);
    expect((await log({ date: "2026-01-05", time: "09:00" })).status).toBe(400); // día de descanso
    expect((await log({ date: "2999-01-01", time: "08:00" })).status).toBe(400);
    prismaMock.medication.findUnique.mockResolvedValue({ ...med, active: false });
    expect((await log({ date: "2026-01-02", time: "08:00" })).status).toBe(400);
  });

  it("deshacer valida date y time", async () => {
    prismaMock.medication.findUnique.mockResolvedValue(med);
    prismaMock.medicationLog.deleteMany.mockResolvedValue({ count: 1 });
    const bad = await callRoute(UNLOG, makeRequest("/api/medications/1/logs?date=2026-01-02", { method: "DELETE" }), { id: "1" });
    expect(bad.status).toBe(400);
    const good = await callRoute(UNLOG, makeRequest("/api/medications/1/logs?date=2026-01-02&time=08:00", { method: "DELETE" }), { id: "1" });
    expect(good.status).toBe(200);
  });
});
