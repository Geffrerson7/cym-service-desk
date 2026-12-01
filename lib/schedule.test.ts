import { describe, expect, it } from "vitest";

import {
  formatSchedule,
  parseStoredSchedule,
  scheduleSchema,
} from "@/lib/schedule";

const weekdays = [1, 2, 3, 4, 5].map((day) => ({
  day,
  opens: "09:00",
  closes: "18:00",
}));

describe("scheduleSchema", () => {
  it("acepta días con hora de apertura y de cierre", () => {
    expect(scheduleSchema.parse(weekdays)).toEqual(weekdays);
  });

  it("ordena los días de lunes a domingo", () => {
    expect(
      scheduleSchema
        .parse([
          { day: 6, opens: "09:00", closes: "13:00" },
          { day: 1, opens: "09:00", closes: "18:00" },
        ])
        .map((d) => d.day),
    ).toEqual([1, 6]);
  });

  it("exige al menos un día de atención", () => {
    const result = scheduleSchema.safeParse([]);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Marca al menos un día de atención.",
    );
  });

  it("la hora de cierre debe ser después de la de apertura", () => {
    const result = scheduleSchema.safeParse([
      { day: 1, opens: "18:00", closes: "09:00" },
    ]);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Lunes: la hora de cierre debe ser después de la de apertura.",
    );
  });

  it.each(["9:00", "24:00", "09:60", "", "abc"])(
    "rechaza la hora %s",
    (time) => {
      expect(
        scheduleSchema.safeParse([{ day: 1, opens: time, closes: "18:00" }])
          .success,
      ).toBe(false);
    },
  );

  it("no permite repetir un día ni días fuera de 1 a 7", () => {
    expect(
      scheduleSchema.safeParse([
        { day: 1, opens: "09:00", closes: "12:00" },
        { day: 1, opens: "14:00", closes: "18:00" },
      ]).success,
    ).toBe(false);
    expect(
      scheduleSchema.safeParse([{ day: 8, opens: "09:00", closes: "18:00" }])
        .success,
    ).toBe(false);
  });
});

describe("formatSchedule", () => {
  it("agrupa los días seguidos con el mismo horario", () => {
    expect(
      formatSchedule([
        ...weekdays,
        { day: 6, opens: "09:00", closes: "13:00" },
      ]),
    ).toBe("Lun a vie, 9:00 a 18:00 · Sáb, 9:00 a 13:00");
  });

  it("dos días seguidos se unen con «y»", () => {
    expect(
      formatSchedule([
        { day: 6, opens: "10:00", closes: "14:00" },
        { day: 7, opens: "10:00", closes: "14:00" },
      ]),
    ).toBe("Sáb y dom, 10:00 a 14:00");
  });

  it("días no seguidos van por separado aunque tengan el mismo horario", () => {
    expect(
      formatSchedule([
        { day: 1, opens: "09:00", closes: "18:00" },
        { day: 3, opens: "09:00", closes: "18:00" },
      ]),
    ).toBe("Lun, 9:00 a 18:00 · Mié, 9:00 a 18:00");
  });

  it("sin días muestra un texto claro", () => {
    expect(formatSchedule([])).toBe("Sin horario registrado");
  });
});

describe("parseStoredSchedule", () => {
  it("lee el JSON guardado en la base", () => {
    expect(parseStoredSchedule(weekdays)).toEqual(weekdays);
  });

  it("si el valor guardado no es válido, devuelve un horario vacío", () => {
    expect(parseStoredSchedule("Lun a sáb 9 a 7")).toEqual([]);
    expect(parseStoredSchedule(null)).toEqual([]);
  });
});
