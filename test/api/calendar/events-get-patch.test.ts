// @vitest-environment node
import { describe, expect, it } from "vitest";
import { GET, PATCH } from "@/app/api/calendar/events/[id]/route";
import { prismaMock } from "../../mocks/prisma";
import { get, patch } from "../../helpers/route";

describe("GET /api/calendar/events/[id]", () => {
  it("devuelve el evento con recordatorios y sin userId", async () => {
    prismaMock.calendarEvent.findUnique.mockResolvedValue({
      id: 4,
      userId: "u1",
      title: "Médico",
      reminders: [],
      recurrence: null,
    });
    const { status, body } = await get(GET, "/api/calendar/events/4", { id: "4" });
    expect(status).toBe(200);
    expect(body).toEqual({ id: 4, title: "Médico", reminders: [], recurrence: null });
  });

  it("404 si no existe y 400 con id inválido", async () => {
    prismaMock.calendarEvent.findUnique.mockResolvedValue(null);
    expect((await get(GET, "/api/calendar/events/9", { id: "9" })).status).toBe(404);
    expect((await get(GET, "/api/calendar/events/abc", { id: "abc" })).status).toBe(400);
  });
});

describe("PATCH /api/calendar/events/[id]", () => {
  it("cambia solo los campos enviados", async () => {
    prismaMock.calendarEvent.findUnique.mockResolvedValue({ id: 4 });
    prismaMock.calendarEvent.update.mockResolvedValue({ id: 4, title: "Médico" });

    const { status } = await patch(PATCH, "/api/calendar/events/4", { time: "15:30", location: "" }, { id: "4" });

    expect(status).toBe(200);
    const data = prismaMock.calendarEvent.update.mock.calls[0][0].data;
    expect(Object.keys(data).sort()).toEqual(["location", "time"]);
    expect(data.location).toBeNull();
    expect(data.time.toISOString().slice(11, 16)).toBe("15:30");
  });

  it("400 con cuerpo vacío u hora inválida; 404 si no existe", async () => {
    expect((await patch(PATCH, "/api/calendar/events/4", {}, { id: "4" })).status).toBe(400);
    expect((await patch(PATCH, "/api/calendar/events/4", { time: "25:00" }, { id: "4" })).status).toBe(400);
    prismaMock.calendarEvent.findUnique.mockResolvedValue(null);
    expect((await patch(PATCH, "/api/calendar/events/4", { title: "X" }, { id: "4" })).status).toBe(404);
  });
});
