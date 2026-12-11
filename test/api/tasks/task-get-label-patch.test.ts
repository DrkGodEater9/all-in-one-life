// @vitest-environment node
import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/tasks/[id]/route";
import { PATCH as PATCH_LABEL } from "@/app/api/tasks/labels/[id]/route";
import { prismaMock } from "../../mocks/prisma";
import { get, patch } from "../../helpers/route";

const task = {
  id: 5,
  userId: "u1",
  title: "Pagar arriendo",
  description: null,
  urgent: true,
  important: true,
  status: "pending",
  date: new Date("2026-12-15T00:00:00Z"),
  time: null,
  recurrence: null,
  recurrenceId: null,
  calendarEventId: null,
  doneAt: null,
  createdAt: new Date("2026-12-01T00:00:00Z"),
  labels: [],
};

describe("GET /api/tasks/[id]", () => {
  it("devuelve el DTO de la tarea", async () => {
    prismaMock.task.findUnique.mockResolvedValue(task);
    const { status, body } = await get(GET, "/api/tasks/5", { id: "5" });
    expect(status).toBe(200);
    expect(body).toMatchObject({ id: 5, title: "Pagar arriendo", date: "2026-12-15", quadrant: "do" });
    expect(body).not.toHaveProperty("userId");
  });

  it("404 si no existe", async () => {
    prismaMock.task.findUnique.mockResolvedValue(null);
    expect((await get(GET, "/api/tasks/9", { id: "9" })).status).toBe(404);
  });
});

describe("PATCH /api/tasks/labels/[id]", () => {
  const label = { id: 2, name: "casa", color: null, _count: { tasks: 3 } };

  it("renombra y conserva el conteo de tareas", async () => {
    prismaMock.taskLabel.findUnique.mockResolvedValue(label);
    prismaMock.taskLabel.findFirst.mockResolvedValue(null);
    prismaMock.taskLabel.update.mockResolvedValue({ ...label, name: "hogar" });

    const { status, body } = await patch(PATCH_LABEL, "/api/tasks/labels/2", { name: "hogar" }, { id: "2" });

    expect(status).toBe(200);
    expect(body).toEqual({ id: 2, name: "hogar", color: null, taskCount: 3 });
  });

  it("400 si el nombre ya existe, 404 si la etiqueta no existe", async () => {
    prismaMock.taskLabel.findUnique.mockResolvedValue(label);
    prismaMock.taskLabel.findFirst.mockResolvedValue({ id: 8, name: "hogar" });
    expect((await patch(PATCH_LABEL, "/api/tasks/labels/2", { name: "hogar" }, { id: "2" })).status).toBe(400);

    prismaMock.taskLabel.findUnique.mockResolvedValue(null);
    expect((await patch(PATCH_LABEL, "/api/tasks/labels/2", { color: "red" }, { id: "2" })).status).toBe(404);
  });
});
