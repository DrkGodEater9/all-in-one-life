// @vitest-environment node
import { describe, expect, it } from "vitest";
import { GET as LIST } from "@/app/api/concepts/route";
import { GET } from "@/app/api/concepts/[id]/route";
import { prismaMock } from "../../mocks/prisma";
import { get } from "../../helpers/route";

const concept = { id: 1, userId: "u1", term: "Latencia", definition: "Tiempo de respuesta", topic: "redes" };

describe("GET /api/concepts/[id]", () => {
  it("devuelve el concepto sin userId", async () => {
    prismaMock.concept.findUnique.mockResolvedValue(concept);
    const { status, body } = await get(GET, "/api/concepts/1", { id: "1" });
    expect(status).toBe(200);
    expect(body).toEqual({ id: 1, term: "Latencia", definition: "Tiempo de respuesta", topic: "redes" });
  });

  it("404 si no existe", async () => {
    prismaMock.concept.findUnique.mockResolvedValue(null);
    expect((await get(GET, "/api/concepts/2", { id: "2" })).status).toBe(404);
  });

  it("el listado tampoco expone userId", async () => {
    prismaMock.concept.findMany.mockResolvedValue([concept]);
    const { body } = await get(LIST, "/api/concepts");
    expect(body[0]).not.toHaveProperty("userId");
  });
});
