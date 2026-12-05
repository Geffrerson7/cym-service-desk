import { describe, expect, it } from "vitest";

import { trackingAccessSchema } from "./tracking";

describe("trackingAccessSchema (HU-20)", () => {
  it.each(["12345678", "20123456789", " 1234 5678 "])("acepta %j", (value) => {
    const result = trackingAccessSchema.safeParse({ document: value });
    expect(result.success).toBe(true);
    expect(result.data?.document).toMatch(/^\d+$/);
  });

  it("pide el documento si está vacío", () => {
    const result = trackingAccessSchema.safeParse({ document: "  " });
    expect(result.error?.issues[0]?.message).toBe("Escribe tu DNI o RUC.");
  });

  it.each(["1234567", "123456789", "1234567890", "abcdefgh", "123456789012"])(
    "rechaza %j",
    (value) => {
      const result = trackingAccessSchema.safeParse({ document: value });
      expect(result.error?.issues[0]?.message).toBe(
        "Escribe un DNI de 8 dígitos o un RUC de 11 dígitos.",
      );
    },
  );
});
