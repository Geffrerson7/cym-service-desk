import { describe, expect, it } from "vitest";

import { getClientIp } from "@/lib/request";

describe("getClientIp", () => {
  it("usa la primera IP de x-forwarded-for (la del cliente en Vercel)", () => {
    const headers = new Headers({
      "x-forwarded-for": "203.0.113.5, 10.0.0.1",
    });
    expect(getClientIp(headers)).toBe("203.0.113.5");
  });

  it("usa x-real-ip si no hay x-forwarded-for", () => {
    expect(getClientIp(new Headers({ "x-real-ip": "198.51.100.7" }))).toBe(
      "198.51.100.7",
    );
  });

  it("devuelve 'unknown' si no hay cabeceras de IP", () => {
    expect(getClientIp(new Headers())).toBe("unknown");
  });
});
