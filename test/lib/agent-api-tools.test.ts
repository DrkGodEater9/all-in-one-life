// @vitest-environment node
import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";
import { API_CATALOG } from "@/lib/api-catalog";
import { findTool, TOOLS } from "@/lib/agent/tools";
import { runAsUser } from "@/lib/user-context";
import { prismaMock } from "../mocks/prisma";

const run = (name: string, args: Record<string, unknown>) => {
  const tool = findTool(name)!;
  return runAsUser("dueno", () => tool.run(tool.schema.parse(args)));
};

describe("herramientas del agente desde el catálogo", () => {
  it("hay una por operación y solo las GET son de lectura", () => {
    expect(TOOLS).toHaveLength(API_CATALOG.length);
    expect(findTool("list_tasks")!.mutates).toBe(false);
    expect(findTool("delete_concept")!.mutates).toBe(true);
  });

  it("reparte los argumentos en ruta y cuerpo e invoca la ruta real", async () => {
    prismaMock.concept.findUnique.mockResolvedValue({ id: 3 });
    prismaMock.concept.update.mockResolvedValue({ id: 3, userId: "dueno", term: "API" });

    const result = await run("update_concept", { id: 3, term: "API" });

    expect(result).toEqual({ id: 3, term: "API" });
    expect(prismaMock.concept.update.mock.calls[0][0]).toEqual({ where: { id: 3 }, data: { term: "API" } });
  });

  it("pasa los filtros como query string", async () => {
    prismaMock.financeTransaction.findMany.mockResolvedValue([
      { id: 1, amount: new Prisma.Decimal("2500"), source: { id: 1, name: "daily" } },
    ]);

    const result = await run("list_transactions", { type: "expense", limit: 10 });

    expect(result).toEqual([{ id: 1, amount: 2500, source: { id: 1, name: "daily" } }]);
    const args = prismaMock.financeTransaction.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ type: "expense" });
    expect(args.take).toBe(10);
  });

  it("los errores de la API vuelven como dato con su status", async () => {
    prismaMock.hackathon.findUnique.mockResolvedValue(null);
    expect(await run("get_hackathon", { id: 9 })).toEqual({ status: 404, error: "Hackatón no encontrado" });
  });

  it("el esquema exige los parámetros de ruta", () => {
    expect(findTool("delete_task")!.schema.safeParse({}).success).toBe(false);
    expect(findTool("create_transaction")!.schema.safeParse({ type: "expense" }).success).toBe(false);
  });
});
