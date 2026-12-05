// @vitest-environment node
import { describe, expect, it } from "vitest";
import { GET, POST } from "@/app/api/hackathons/route";
import { DELETE, GET as GET_ONE, PATCH } from "@/app/api/hackathons/[id]/route";
import { prismaMock } from "../../mocks/prisma";
import { del, get, patch, post } from "../../helpers/route";
import { signOut } from "../../mocks/session";

const row = { id: 1, userId: "u1", name: "Hack", pending: [], status: "aun_no_abre" };

describe("GET /api/hackathons", () => {
  it("lista sin exponer userId y filtra por estado", async () => {
    prismaMock.hackathon.findMany.mockResolvedValue([row]);
    const { status, body } = await get(GET, "/api/hackathons?status=inscrito");
    expect(status).toBe(200);
    expect(body).toEqual([{ id: 1, name: "Hack", pending: [], status: "aun_no_abre" }]);
    expect(prismaMock.hackathon.findMany.mock.calls[0][0].where).toEqual({ status: "inscrito" });
  });

  it("responde 401 sin sesión", async () => {
    signOut();
    expect((await get(GET, "/api/hackathons")).status).toBe(401);
  });
});

describe("POST /api/hackathons", () => {
  it("crea y convierte fechas: ISO con offset y YYYY-MM-DD como medianoche de Bogotá", async () => {
    prismaMock.hackathon.create.mockResolvedValue(row);
    prismaMock.calendarEvent.findMany.mockResolvedValue([]);
    const { status } = await post(POST, "/api/hackathons", {
      name: "Hack",
      startsAt: "2026-12-12T13:00:00-05:00",
      signupClosesAt: "2027-02-15",
      endsAt: null,
      url: "",
    });
    expect(status).toBe(201);
    const data = prismaMock.hackathon.create.mock.calls[0][0].data;
    expect(data.startsAt.toISOString()).toBe("2026-12-12T18:00:00.000Z");
    expect(data.signupClosesAt.toISOString()).toBe("2027-02-15T05:00:00.000Z");
    expect(data.endsAt).toBeNull();
    expect(data.url).toBeNull();
  });

  it("rechaza nombre vacío, fecha inválida y estado desconocido con 400", async () => {
    expect((await post(POST, "/api/hackathons", { name: "" })).status).toBe(400);
    expect((await post(POST, "/api/hackathons", { name: "x", startsAt: "mañana" })).status).toBe(400);
    expect((await post(POST, "/api/hackathons", { name: "x", status: "raro" })).status).toBe(400);
  });
});

describe("calendario", () => {
  const at = (iso: string) => new Date(iso);
  const withDates = {
    ...row,
    name: "Hack",
    datesConfidence: "confirmada",
    location: "Bogotá",
    url: "https://x.dev",
    startsAt: at("2026-12-12T18:00:00.000Z"), // 13:00 Bogotá
    signupClosesAt: at("2027-02-15T05:00:00.000Z"), // fecha sin hora → 09:00
    submissionDueAt: null,
  };

  it("al crear, agrega el evento de inicio (y cierre de inscripción) en hora de Bogotá", async () => {
    prismaMock.hackathon.create.mockResolvedValue(withDates);
    prismaMock.calendarEvent.findMany.mockResolvedValue([]);
    const { status } = await post(POST, "/api/hackathons", { name: "Hack" });
    expect(status).toBe(201);
    const created = prismaMock.calendarEvent.create.mock.calls.map((c: any) => c[0].data);
    expect(created).toHaveLength(2);
    expect(created[0]).toMatchObject({ title: "Hack: inicio", source: "hackathon:1:start", category: "work" });
    expect(created[0].date.toISOString().slice(0, 10)).toBe("2026-12-12");
    expect(created[0].time.toISOString().slice(11, 16)).toBe("13:00");
    expect(created[1].source).toBe("hackathon:1:signup-close");
    expect(created[1].time.toISOString().slice(11, 16)).toBe("09:00");
  });

  it("con fechas estimadas NO crea cierre ni entrega, solo apertura/inicio marcado como estimado", async () => {
    prismaMock.hackathon.create.mockResolvedValue({
      ...withDates,
      datesConfidence: "estimada",
      signupOpensAt: at("2027-01-28T05:00:00.000Z"),
      startsAt: at("2027-01-28T05:00:00.000Z"),
      signupClosesAt: at("2027-04-30T05:00:00.000Z"),
      submissionDueAt: at("2027-05-01T05:00:00.000Z"),
    });
    prismaMock.calendarEvent.findMany.mockResolvedValue([]);
    await post(POST, "/api/hackathons", { name: "Hack", datesConfidence: "estimada" });
    const created = prismaMock.calendarEvent.create.mock.calls.map((c: any) => c[0].data);
    expect(created.map((e: any) => e.source)).toEqual(["hackathon:1:start"]); // abre = inicio: uno solo
    expect(created[0].title).toBe("Hack: inicio (fecha estimada)");
  });

  it("al editar la fecha actualiza el evento existente y borra los que ya no aplican", async () => {
    prismaMock.hackathon.findUnique.mockResolvedValue({ id: 1 });
    prismaMock.hackathon.update.mockResolvedValue({ ...withDates, signupClosesAt: null });
    prismaMock.calendarEvent.findMany.mockResolvedValue([
      { id: 10, source: "hackathon:1:start" },
      { id: 11, source: "hackathon:1:signup-close" },
    ]);
    await patch(PATCH, "/api/hackathons/1", { startsAt: "2026-12-12T13:00:00-05:00" }, { id: "1" });
    expect(prismaMock.calendarEvent.update.mock.calls[0][0].where).toEqual({ id: 10 });
    expect(prismaMock.calendarEvent.create).not.toHaveBeenCalled();
    expect(prismaMock.calendarEvent.deleteMany.mock.calls[0][0].where).toEqual({ id: { in: [11] } });
  });

  it("marcar un pendiente no toca el calendario", async () => {
    prismaMock.hackathon.findUnique.mockResolvedValue({ id: 1 });
    prismaMock.hackathon.update.mockResolvedValue(withDates);
    await patch(PATCH, "/api/hackathons/1", { pending: [] }, { id: "1" });
    expect(prismaMock.calendarEvent.findMany).not.toHaveBeenCalled();
  });

  it("al borrar el hackatón borra sus eventos", async () => {
    prismaMock.hackathon.findUnique.mockResolvedValue({ id: 1 });
    prismaMock.hackathon.delete.mockResolvedValue(row);
    await del(DELETE, "/api/hackathons/1", { id: "1" });
    expect(prismaMock.calendarEvent.deleteMany.mock.calls[0][0].where).toEqual({
      source: { startsWith: "hackathon:1:" },
    });
  });
});

describe("/api/hackathons/[id]", () => {
  const ctx = { id: "1" };

  it("GET devuelve 404 si no existe", async () => {
    prismaMock.hackathon.findUnique.mockResolvedValue(null);
    expect((await get(GET_ONE, "/api/hackathons/1", ctx)).status).toBe(404);
  });

  it("PATCH solo envía los campos recibidos y permite borrar una fecha con null", async () => {
    prismaMock.hackathon.findUnique.mockResolvedValue({ id: 1 });
    prismaMock.hackathon.update.mockResolvedValue(row);
    const { status } = await patch(PATCH, "/api/hackathons/1", { status: "inscrito", endsAt: null }, ctx);
    expect(status).toBe(200);
    expect(prismaMock.hackathon.update.mock.calls[0][0].data).toEqual({ status: "inscrito", endsAt: null });
  });

  it("PATCH vacío da 400", async () => {
    expect((await patch(PATCH, "/api/hackathons/1", {}, ctx)).status).toBe(400);
  });

  it("DELETE borra y responde success", async () => {
    prismaMock.hackathon.findUnique.mockResolvedValue({ id: 1 });
    prismaMock.hackathon.delete.mockResolvedValue(row);
    const { status, body } = await del(DELETE, "/api/hackathons/1", ctx);
    expect(status).toBe(200);
    expect(body).toEqual({ success: true });
  });
});
