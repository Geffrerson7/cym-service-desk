import { afterEach, describe, expect, it, vi } from "vitest";

import {
  addMonths,
  daysBetween,
  dbDateToPlainDate,
  formatTypedDate,
  isPlainDate,
  plainDateToTyped,
  typedDateToPlain,
  plainDateToDbDate,
  toLimaPlainDate,
  todayInLima,
} from "@/lib/dates";

describe("toLimaPlainDate", () => {
  it("convierte un instante UTC al día calendario de Lima (UTC-5)", () => {
    expect(toLimaPlainDate(new Date("2026-12-01T15:00:00Z"))).toBe(
      "2026-12-01",
    );
  });

  it("a las 23:30 en Lima sigue siendo el mismo día aunque en UTC ya sea el siguiente", () => {
    // 2026-12-01 04:30 UTC = 2026-11-30 23:30 en Lima.
    expect(toLimaPlainDate(new Date("2026-12-01T04:30:00Z"))).toBe(
      "2026-11-30",
    );
  });

  it("a las 00:00 en Lima ya es el día siguiente", () => {
    // 2026-12-01 05:00 UTC = 2026-12-01 00:00 en Lima.
    expect(toLimaPlainDate(new Date("2026-12-01T05:00:00Z"))).toBe(
      "2026-12-01",
    );
  });
});

describe("todayInLima", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("usa la zona horaria de Lima aunque el servidor esté en UTC", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-01T03:00:00Z")); // 31/12 22:00 en Lima
    expect(todayInLima()).toBe("2026-12-31");
  });
});

describe("addMonths", () => {
  it("suma meses manteniendo el día", () => {
    expect(addMonths("2026-01-15", 12)).toBe("2027-01-15");
  });

  it("ajusta al último día cuando el mes destino es más corto", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29"); // año bisiesto
  });

  it("cruza el cambio de año", () => {
    expect(addMonths("2026-11-30", 3)).toBe("2027-02-28");
  });
});

describe("daysBetween", () => {
  it("cuenta días calendario entre dos fechas", () => {
    expect(daysBetween("2026-01-01", "2026-03-02")).toBe(60);
    expect(daysBetween("2026-03-02", "2026-03-02")).toBe(0);
  });

  it("devuelve un número negativo si la segunda fecha es anterior", () => {
    expect(daysBetween("2026-03-02", "2026-03-01")).toBe(-1);
  });
});

describe("fechas de la base de datos (@db.Date)", () => {
  it("lee una columna Date (medianoche UTC) sin correrla un día", () => {
    expect(dbDateToPlainDate(new Date("2026-05-10T00:00:00Z"))).toBe(
      "2026-05-10",
    );
  });

  it("convierte una fecha calendario al valor que guarda Prisma", () => {
    expect(plainDateToDbDate("2026-05-10").toISOString()).toBe(
      "2026-05-10T00:00:00.000Z",
    );
  });
});

describe("isPlainDate", () => {
  it("acepta solo fechas reales con formato AAAA-MM-DD", () => {
    expect(isPlainDate("2026-02-28")).toBe(true);
    expect(isPlainDate("2026-02-30")).toBe(false);
    expect(isPlainDate("2026-2-28")).toBe(false);
    expect(isPlainDate("28/02/2026")).toBe(false);
  });
});

describe("formatPlainDate", () => {
  it("muestra la fecha calendario como dd/mm/aaaa", async () => {
    const { formatPlainDate } = await import("@/lib/dates");
    expect(formatPlainDate("2027-01-10")).toBe("10/01/2027");
    expect(formatPlainDate("2026-12-31")).toBe("31/12/2026");
  });
});

describe("startOfLimaDay", () => {
  it("el día en Lima empieza a las 05:00 UTC (UTC−5 sin horario de verano)", async () => {
    const { startOfLimaDay } = await import("@/lib/dates");
    expect(startOfLimaDay("2026-12-01")).toEqual(
      new Date("2026-12-01T05:00:00Z"),
    );
    // 23:30 del 30/11 en Lima todavía es antes del 01/12.
    expect(
      new Date("2026-12-01T04:30:00Z") < startOfLimaDay("2026-12-01"),
    ).toBe(true);
  });
});

describe("campo de fecha en dd/mm/aaaa", () => {
  it.each([
    ["", ""],
    ["1", "1"],
    ["15", "15"],
    ["150", "15/0"],
    ["1506", "15/06"],
    ["15062", "15/06/2"],
    ["15062026", "15/06/2026"],
    ["15/06/2026", "15/06/2026"],
    ["15-06-2026x9", "15/06/2026"],
  ])("al escribir %j muestra %j", (typed, shown) => {
    expect(formatTypedDate(typed)).toBe(shown);
  });

  it("completo se convierte a AAAA-MM-DD; incompleto queda vacío", () => {
    expect(typedDateToPlain("15/06/2026")).toBe("2026-06-15");
    expect(typedDateToPlain("15/06/20")).toBe("");
    // Una fecha imposible se entrega igual: el esquema la marca como inválida.
    expect(typedDateToPlain("31/02/2026")).toBe("2026-02-31");
    expect(isPlainDate(typedDateToPlain("31/02/2026"))).toBe(false);
  });

  it("muestra una fecha guardada como dd/mm/aaaa", () => {
    expect(plainDateToTyped("2026-06-15")).toBe("15/06/2026");
    expect(plainDateToTyped("")).toBe("");
    expect(plainDateToTyped("2026-02-31")).toBe("");
  });
});
