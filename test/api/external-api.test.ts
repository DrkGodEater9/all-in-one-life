// @vitest-environment node
import { describe, expect, it } from "vitest";
import { GET as OPENAPI } from "@/app/api/openapi.json/route";
import { GET as GET_TASK, PATCH as PATCH_TASK } from "@/app/api/tasks/[id]/route";
import { GET as LIST_CONCEPTS } from "@/app/api/concepts/route";
import { DELETE as DELETE_DEBT } from "@/app/api/finance/debts/[id]/route";
import { PATCH as PATCH_TX } from "@/app/api/finance/transactions/[id]/route";
import { API_CATALOG, CATALOG_MODULES } from "@/lib/api-catalog";
import { prismaMock } from "../mocks/prisma";
import { callRoute, get, makeRequest } from "../helpers/route";
import { signOut } from "../mocks/session";

const TOKEN = "pos_" + "b".repeat(32);
const bearer = (path: string, method = "GET", body?: unknown) =>
  makeRequest(path, { method, body, headers: { authorization: `Bearer ${TOKEN}` } });

function tokenWithScopes(scopes: string[]) {
  prismaMock.apiToken.findUnique.mockResolvedValue({ id: 1, userId: "dueno", scopes });
  prismaMock.apiToken.update.mockResolvedValue({});
}

describe("tokens con alcance sobre las rutas reales", () => {
  it("tasks:read permite ver una tarea pero no modificarla (403)", async () => {
    signOut();
    tokenWithScopes(["tasks:read"]);
    prismaMock.task.findUnique.mockResolvedValue(null);

    expect((await callRoute(GET_TASK, bearer("/api/tasks/5"), { id: "5" })).status).toBe(404);
    const denied = await callRoute(PATCH_TASK, bearer("/api/tasks/5", "PATCH", { title: "x" }), { id: "5" });
    expect(denied.status).toBe(403);
    expect(denied.body.error).toMatch(/permiso/);
    expect(prismaMock.task.update).not.toHaveBeenCalled();
  });

  it("un token de finanzas no puede leer conceptos ni borrar con solo lectura", async () => {
    signOut();
    tokenWithScopes(["finance:read"]);
    expect((await callRoute(LIST_CONCEPTS, bearer("/api/concepts"))).status).toBe(403);
    expect((await callRoute(DELETE_DEBT, bearer("/api/finance/debts/3", "DELETE"), { id: "3" })).status).toBe(403);
    expect(prismaMock.financeDebt.delete).not.toHaveBeenCalled();
  });

  it("finance:write deja modificar una transacción y valida con 400", async () => {
    signOut();
    tokenWithScopes(["finance:write"]);
    const res = await callRoute(PATCH_TX, bearer("/api/finance/transactions/7", "PATCH", {}), { id: "7" });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: "Datos inválidos" });
  });

  it("un token inválido sin sesión da 401", async () => {
    signOut();
    prismaMock.apiToken.findUnique.mockResolvedValue(null);
    expect((await callRoute(LIST_CONCEPTS, bearer("/api/concepts"))).status).toBe(401);
  });
});

describe("GET /api/openapi.json", () => {
  it("es pública y documenta cada operación del catálogo con su scope", async () => {
    signOut();
    const { status, body } = await get(OPENAPI, "/api/openapi.json");
    expect(status).toBe(200);
    expect(body.openapi).toBe("3.1.0");
    expect(body.servers[0].url).toBe("http://localhost:3000");

    const ops = Object.values(body.paths).flatMap((p: any) => Object.values(p)) as any[];
    expect(ops).toHaveLength(API_CATALOG.length);
    expect(new Set(ops.map((o) => o.operationId)).size).toBe(ops.length);

    const update = body.paths["/api/finance/transactions/{id}"].patch;
    expect(update["x-scope"]).toBe("finance:write");
    expect(update.parameters[0]).toMatchObject({ name: "id", in: "path", required: true });
    expect(update.requestBody.content["application/json"].schema.properties.category.enum).toContain("salud");

    const list = body.paths["/api/tasks"].get;
    expect(list["x-scope"]).toBe("tasks:read");
    expect(list.parameters.map((p: any) => p.name)).toContain("status");
  });

  it("cubre listar, ver, crear, modificar y eliminar en los 6 módulos", () => {
    for (const module of CATALOG_MODULES) {
      const methods = new Set(API_CATALOG.filter((e) => e.module === module).map((e) => e.method));
      expect([...methods].sort(), module).toEqual(["DELETE", "GET", "PATCH", "POST"]);
    }
  });
});
