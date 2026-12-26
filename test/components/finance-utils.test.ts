import { describe, expect, it } from "vitest";
import { formatMonthLabel } from "@/components/modules/finance/finance-utils";

describe("formatMonthLabel", () => {
  it("nombra el mes pedido en husos negativos, no el anterior", () => {
    const tz = process.env.TZ;
    process.env.TZ = "America/Bogota";
    try {
      expect(formatMonthLabel("2026-12")).toContain("diciembre");
      expect(formatMonthLabel("2027-01")).toContain("enero");
    } finally {
      if (tz === undefined) delete process.env.TZ;
      else process.env.TZ = tz;
    }
  });
});
