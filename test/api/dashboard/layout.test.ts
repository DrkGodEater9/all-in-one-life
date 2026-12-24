// @vitest-environment node
import { describe, expect, it } from "vitest";
import { GET, PUT } from "@/app/api/dashboard/layout/route";
import { prismaMock } from "../../mocks/prisma";
import { callRoute, get, makeRequest } from "../../helpers/route";

const put = (body: unknown) => callRoute(PUT, makeRequest("/api/dashboard/layout", { method: "PUT", body }));

describe("/api/dashboard/layout", () => {
  it("GET devuelve null si nunca lo cambió", async () => {
    prismaMock.dashboardLayout.findFirst.mockResolvedValue(null);
    const { status, body } = await get(GET, "/api/dashboard/layout");
    expect(status).toBe(200);
    expect(body).toBeNull();
  });

  it("GET devuelve el acomodo sin userId", async () => {
    prismaMock.dashboardLayout.findFirst.mockResolvedValue({ id: 1, userId: "u", columns: [["a"]], order: ["a"] });
    const { body } = await get(GET, "/api/dashboard/layout");
    expect(body).toEqual({ columns: [["a"]], order: ["a"], wide: null, hidden: [], hiddenWidgets: [] });
  });

  it("GET devuelve los tamaños elegidos", async () => {
    prismaMock.dashboardLayout.findFirst.mockResolvedValue({ id: 1, columns: [], order: [], wide: ["finance"] });
    const { body } = await get(GET, "/api/dashboard/layout");
    expect(body.wide).toEqual(["finance"]);
  });

  it("PUT guarda los tamaños sin repetidos y sin tocar el resto", async () => {
    prismaMock.dashboardLayout.findFirst.mockResolvedValue({ id: 5 });
    prismaMock.dashboardLayout.update.mockResolvedValue({ columns: [], order: [], wide: ["finance"] });
    const { status } = await put({ wide: ["finance", "finance"] });
    expect(status).toBe(200);
    expect(prismaMock.dashboardLayout.update.mock.calls[0][0].data).toEqual({ wide: ["finance"] });
  });

  it("PUT crea la primera vez y actualiza después", async () => {
    prismaMock.dashboardLayout.findFirst.mockResolvedValue(null);
    prismaMock.dashboardLayout.create.mockResolvedValue({});
    expect((await put({ columns: [["finance"], [], []], order: ["finance"] })).status).toBe(200);
    expect(prismaMock.dashboardLayout.create).toHaveBeenCalled();

    prismaMock.dashboardLayout.findFirst.mockResolvedValue({ id: 5 });
    prismaMock.dashboardLayout.update.mockResolvedValue({});
    await put({ columns: [[], [], []], order: [] });
    expect(prismaMock.dashboardLayout.update.mock.calls[0][0].where).toEqual({ id: 5 });
  });

  it("PUT guarda módulos y widgets ocultos sin tocar el acomodo", async () => {
    prismaMock.dashboardLayout.findFirst.mockResolvedValue({ id: 5 });
    prismaMock.dashboardLayout.update.mockResolvedValue({
      columns: [], order: [], hidden: ["gym", "gym"], hiddenWidgets: ["blog"],
    });
    const { status, body } = await put({ hidden: ["gym", "gym"], hiddenWidgets: ["blog"] });
    expect(status).toBe(200);
    expect(prismaMock.dashboardLayout.update.mock.calls[0][0].data).toEqual({ hidden: ["gym"], hiddenWidgets: ["blog"] });
    expect(body.hidden).toEqual(["gym"]);
  });

  it.each([
    ["módulo desconocido", { hidden: ["inventado"] }],
    ["cuerpo vacío", {}],
    ["más de 3 columnas", { columns: [[], [], [], []], order: [] }],
    ["ids no texto", { columns: [[1]], order: [] }],
    ["tipo inválido", { columns: "x" }],
  ])("400: %s", async (_n, body) => {
    expect((await put(body)).status).toBe(400);
  });
});
