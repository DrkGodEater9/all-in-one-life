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
