// @vitest-environment node
import { describe, expect, it } from "vitest";
import { GET as LIST_APPS } from "@/app/api/jobs/applications/route";
import { GET as GET_APP } from "@/app/api/jobs/applications/[id]/route";
import { GET as LIST_PORTALS } from "@/app/api/jobs/portals/route";
import { GET as GET_PORTAL } from "@/app/api/jobs/portals/[id]/route";
import { prismaMock } from "../../mocks/prisma";
import { get } from "../../helpers/route";

const app = {
  id: 1,
  userId: "u1",
  company: "Acme",
  position: "Backend",
  status: "entrevista",
  appliedAt: new Date("2026-11-20T00:00:00Z"),
};

describe("GET /api/jobs/applications", () => {
  it("filtra por estado y texto (empresa o cargo)", async () => {
    prismaMock.jobApplication.findMany.mockResolvedValue([app]);
    const { status, body } = await get(LIST_APPS, "/api/jobs/applications?status=entrevista&q=acme");
    expect(status).toBe(200);
    expect(body[0]).not.toHaveProperty("userId");
    expect(prismaMock.jobApplication.findMany.mock.calls[0][0].where).toEqual({
      status: "entrevista",
      OR: [
        { company: { contains: "acme", mode: "insensitive" } },
        { position: { contains: "acme", mode: "insensitive" } },
      ],
    });
  });

  it("400 con un estado desconocido", async () => {
    expect((await get(LIST_APPS, "/api/jobs/applications?status=raro")).status).toBe(400);
  });
});

describe("GET /api/jobs/applications/[id]", () => {
  it("devuelve la postulación con la fecha como día", async () => {
    prismaMock.jobApplication.findUnique.mockResolvedValue(app);
    const { status, body } = await get(GET_APP, "/api/jobs/applications/1", { id: "1" });
    expect(status).toBe(200);
    expect(body).toMatchObject({ id: 1, company: "Acme", appliedAt: "2026-11-20" });
    expect(body).not.toHaveProperty("userId");
  });

  it("404 si no existe", async () => {
    prismaMock.jobApplication.findUnique.mockResolvedValue(null);
    expect((await get(GET_APP, "/api/jobs/applications/2", { id: "2" })).status).toBe(404);
  });
});

describe("portales", () => {
  it("lista filtrando por estado y ve uno por id", async () => {
    prismaMock.jobPortal.findMany.mockResolvedValue([]);
    await get(LIST_PORTALS, "/api/jobs/portals?status=pendiente");
    expect(prismaMock.jobPortal.findMany.mock.calls[0][0].where).toEqual({ status: "pendiente" });

    prismaMock.jobPortal.findUnique.mockResolvedValue({ id: 3, userId: "u1", name: "LinkedIn" });
    const { body } = await get(GET_PORTAL, "/api/jobs/portals/3", { id: "3" });
    expect(body).toEqual({ id: 3, name: "LinkedIn" });

    prismaMock.jobPortal.findUnique.mockResolvedValue(null);
    expect((await get(GET_PORTAL, "/api/jobs/portals/4", { id: "4" })).status).toBe(404);
  });
});
