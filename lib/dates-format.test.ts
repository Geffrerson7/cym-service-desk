import { describe, expect, it } from "vitest";

import { formatLimaDate, formatLimaDateTime } from "./dates";

describe("formato de fechas en America/Lima", () => {
  it("muestra la fecha y hora de Lima, no la de UTC", () => {
    // 04:30 UTC del 2 de diciembre = 23:30 del 1 de diciembre en Lima.
    const instant = new Date("2026-12-02T04:30:00Z");
    expect(formatLimaDate(instant)).toBe("01/12/2026");
    expect(formatLimaDateTime(instant)).toMatch(/^01\/12\/2026,? 23:30$/);
  });

  it("después de medianoche en Lima ya es el día siguiente", () => {
    expect(formatLimaDate(new Date("2026-12-02T05:00:00Z"))).toBe("02/12/2026");
  });
});
