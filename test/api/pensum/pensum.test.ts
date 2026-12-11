// @vitest-environment node
import { describe, expect, it } from "vitest";
import { GET, POST, PUT } from "@/app/api/pensum/route";
import { DELETE, PUT as PUT_COURSE } from "@/app/api/pensum/courses/[key]/route";
import { prismaMock } from "../../mocks/prisma";
import { del, get, post, put } from "../../helpers/route";
import { signOut } from "../../mocks/session";

const row = {
  id: 1,
  userId: "u1",
  key: "25941",
  status: "vista",
  period: 1,
  grade: 4.2,
  name: null,
  cuts: [],
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe("GET /api/pensum", () => {
  it("devuelve ruta y materias por clave, sin userId", async () => {
    prismaMock.pensumPlan.findFirst.mockResolvedValue({ id: 1, route: "datos" });
    prismaMock.pensumCourse.findMany.mockResolvedValue([row]);
    const { status, body } = await get(GET, "/api/pensum");
    expect(status).toBe(200);
    expect(body).toEqual({
      route: "datos",
      courses: { "25941": { status: "vista", period: 1, grade: 4.2, cuts: [] } },
    });
  });

  it("responde 401 sin sesión", async () => {
    signOut();
    expect((await get(GET, "/api/pensum")).status).toBe(401);
  });
});

describe("PUT /api/pensum", () => {
  it("crea la fila de la ruta si no existe y rechaza rutas desconocidas", async () => {
    prismaMock.pensumPlan.findFirst.mockResolvedValue(null);
    prismaMock.pensumPlan.create.mockResolvedValue({ id: 1, route: "redes" });
    prismaMock.pensumCourse.findMany.mockResolvedValue([]);
    expect((await put(PUT, "/api/pensum", { route: "redes" })).status).toBe(200);
    expect(prismaMock.pensumPlan.create.mock.calls[0][0].data).toEqual({ route: "redes" });
    expect((await put(PUT, "/api/pensum", { route: "magia" })).status).toBe(400);
  });
});

describe("PUT /api/pensum/courses/[key]", () => {
  it("crea la materia y descarta la nota si no está vista", async () => {
    prismaMock.pensumCourse.findFirst.mockResolvedValue(null);
    prismaMock.pensumCourse.create.mockResolvedValue({ ...row, status: "cursando", grade: null });
    const { status } = await put(PUT_COURSE, "/api/pensum/courses/25941", {
      status: "cursando",
      period: 3,
      grade: 4,
      cuts: [{ weight: 35, grade: 4 }],
    }, { key: "25941" });
    expect(status).toBe(200);
    expect(prismaMock.pensumCourse.create.mock.calls[0][0].data).toMatchObject({
      key: "25941",
      status: "cursando",
      period: 3,
      grade: null,
      cuts: [{ weight: 35, grade: 4 }],
    });
  });

  it("exige nota en 'vista', escala 0–5 y una clave de la malla", async () => {
    const p = (body: unknown, key = "25941") =>
      put(PUT_COURSE, `/api/pensum/courses/${key}`, body, { key });
    expect((await p({ status: "vista", period: 1 })).status).toBe(400);
    expect((await p({ status: "vista", period: 1, grade: 5.5 })).status).toBe(400);
    expect((await p({ status: "planeada", period: 1 }, "nope")).status).toBe(400);
  });
});

describe("DELETE /api/pensum/courses/[key]", () => {
  it("desmarca por clave", async () => {
    prismaMock.pensumCourse.deleteMany.mockResolvedValue({ count: 1 });
    expect((await del(DELETE, "/api/pensum/courses/ext-1", { key: "ext-1" })).status).toBe(200);
    expect(prismaMock.pensumCourse.deleteMany.mock.calls[0][0].where).toEqual({ key: "ext-1" });
  });
});

describe("POST /api/pensum", () => {
  it("importa varias materias y la ruta en una transacción", async () => {
    prismaMock.pensumPlan.findFirst.mockResolvedValue({ id: 1, route: "general" });
    prismaMock.pensumPlan.update.mockResolvedValue({ id: 1, route: "software" });
    prismaMock.pensumCourse.findFirst.mockResolvedValue(null);
    prismaMock.pensumCourse.create.mockResolvedValue(row);
    prismaMock.pensumCourse.findMany.mockResolvedValue([row]);
    const { status } = await post(POST, "/api/pensum", {
      route: "software",
      courses: { "25941": { status: "vista", period: 1, grade: 4.2, cuts: [] } },
    });
    expect(status).toBe(200);
    expect(prismaMock.$transaction).toHaveBeenCalled();
    expect(prismaMock.pensumCourse.create).toHaveBeenCalledTimes(1);
  });
});
