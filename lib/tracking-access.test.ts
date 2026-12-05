import { describe, expect, it } from "vitest";

import { generateTrackingToken } from "./order-number";
import {
  createTrackingAccess,
  isTrackingTokenFormat,
  TRACKING_ACCESS_SECONDS,
  verifyTrackingAccess,
} from "./tracking-access";

const SECRET = "secreto-de-prueba";
const NOW = Date.UTC(2026, 11, 5, 15, 0, 0);

describe("isTrackingTokenFormat", () => {
  it("acepta los tokens que genera el sistema", () => {
    expect(isTrackingTokenFormat(generateTrackingToken())).toBe(true);
  });

  it.each(["", "abc", "TRU-000123", `${"a".repeat(42)}!`, "a".repeat(44)])(
    "rechaza %j",
    (token) => {
      expect(isTrackingTokenFormat(token)).toBe(false);
    },
  );
});

describe("acceso firmado a la consulta (HU-20)", () => {
  const token = generateTrackingToken();

  it("vale para el mismo token antes de vencer", () => {
    const access = createTrackingAccess(token, SECRET, NOW);
    expect(verifyTrackingAccess(access, token, SECRET, NOW)).toBe(true);
    expect(
      verifyTrackingAccess(
        access,
        token,
        SECRET,
        NOW + TRACKING_ACCESS_SECONDS * 1000 - 1,
      ),
    ).toBe(true);
  });

  it("vence a las horas configuradas", () => {
    const access = createTrackingAccess(token, SECRET, NOW);
    expect(
      verifyTrackingAccess(
        access,
        token,
        SECRET,
        NOW + TRACKING_ACCESS_SECONDS * 1000,
      ),
    ).toBe(false);
  });

  it("no sirve para otra orden", () => {
    const access = createTrackingAccess(token, SECRET, NOW);
    expect(
      verifyTrackingAccess(access, generateTrackingToken(), SECRET, NOW),
    ).toBe(false);
  });

  it("no sirve con otro secreto", () => {
    const access = createTrackingAccess(token, SECRET, NOW);
    expect(verifyTrackingAccess(access, token, "otro", NOW)).toBe(false);
  });

  it("rechaza una fecha de vencimiento alterada", () => {
    const access = createTrackingAccess(token, SECRET, NOW);
    const [expiresAt, signature] = access.split(".");
    const extended = `${Number(expiresAt) + 86_400_000}.${signature}`;
    expect(verifyTrackingAccess(extended, token, SECRET, NOW)).toBe(false);
  });

  it.each([undefined, "", "abc", "123", "123.", ".firma", "1.2.3", "x.firma"])(
    "rechaza el valor %j",
    (value) => {
      expect(verifyTrackingAccess(value, token, SECRET, NOW)).toBe(false);
    },
  );
});
