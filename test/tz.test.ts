import { describe, expect, it } from "vitest";
import { dateKeyInZone, minutesInZone, timeInZone } from "@/lib/tz";

describe("zona horaria America/Bogota", () => {
  it("a las 8 pm en Bogotá todavía es el mismo día (en UTC ya es el siguiente)", () => {
    const d = new Date("2026-12-24T01:00:00Z");
    expect(d.toISOString().slice(0, 10)).toBe("2026-12-24");
    expect(dateKeyInZone(d)).toBe("2026-12-23");
    expect(timeInZone(d)).toBe("20:00");
    expect(minutesInZone(d)).toBe(1200);
  });
  it("después de medianoche en Bogotá cambia el día", () => {
    const d = new Date("2026-12-24T05:30:00Z");
    expect(dateKeyInZone(d)).toBe("2026-12-24");
    expect(timeInZone(d)).toBe("00:30");
  });
  it("respeta otra zona si se pide", () => {
    expect(dateKeyInZone(new Date("2026-12-24T01:00:00Z"), "Asia/Tokyo")).toBe("2026-12-24");
  });
});
