import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { OrderStatus } from "@/generated/prisma/enums";
import { TOO_MANY_ATTEMPTS } from "@/lib/action-result";
import { generateTrackingToken } from "@/lib/order-number";
import {
  createTrackingAccess,
  verifyTrackingAccess,
} from "@/lib/tracking-access";

const orderRepo = vi.hoisted(() => ({ findOrderByTrackingToken: vi.fn() }));
const rateLimit = vi.hoisted(() => ({
  hitRateLimit: vi.fn(),
  resetRateLimit: vi.fn(),
}));
vi.mock("@/repositories/order-repository", () => orderRepo);
vi.mock("@/repositories/rate-limit-repository", () => rateLimit);

const {
  DOCUMENT_MISMATCH,
  getTrackingView,
  ORDER_NOT_FOUND,
  STA_PENDING_NOTE,
  STA_SENT_NOTE,
  verifyTrackingDocument,
} = await import("./tracking");

const SECRET = "secreto-de-prueba";
const TOKEN = generateTrackingToken();

function storedOrder(
  overrides: { status?: OrderStatus; staSentAt?: Date | null } = {},
) {
  return {
    number: "TRU-000123",
    status: overrides.status ?? "EN_DIAGNOSTICO",
    // 23:30 del 3 de diciembre en Lima = 04:30 UTC del día siguiente.
    receivedAt: new Date("2026-12-04T04:30:00Z"),
    brand: "HP",
    model: "Pavilion 15",
    staSentAt: overrides.staSentAt ?? null,
    equipmentType: { name: "Laptop" },
    customer: { documentNumber: "12345678" },
    branch: {
      name: "Sucursal Centro",
      address: "Jr. Pizarro 123, Trujillo",
      whatsapp: "987654321",
      openingSchedule: [{ day: 1, opens: "09:00", closes: "18:00" }],
    },
  };
}

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", SECRET);
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-05T15:00:00Z"));
  rateLimit.hitRateLimit.mockResolvedValue(1);
  rateLimit.resetRateLimit.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("getTrackingView (HU-20)", () => {
  it("un token con otra forma es “no encontrada” sin consultar la base", async () => {
    await expect(getTrackingView("TRU-000123", undefined)).resolves.toEqual({
      status: "not-found",
    });
    expect(orderRepo.findOrderByTrackingToken).not.toHaveBeenCalled();
  });

  it("un token inexistente es “no encontrada” (criterio 2)", async () => {
    orderRepo.findOrderByTrackingToken.mockResolvedValue(null);
    await expect(getTrackingView(TOKEN, undefined)).resolves.toEqual({
      status: "not-found",
    });
  });

  it("sin acceso pide el documento y no devuelve datos de la orden", async () => {
    orderRepo.findOrderByTrackingToken.mockResolvedValue(storedOrder());
    await expect(getTrackingView(TOKEN, undefined)).resolves.toEqual({
      status: "locked",
    });
  });

  it("el acceso de otra orden no abre esta", async () => {
    orderRepo.findOrderByTrackingToken.mockResolvedValue(storedOrder());
    const other = createTrackingAccess(generateTrackingToken(), SECRET);
    await expect(getTrackingView(TOKEN, other)).resolves.toEqual({
      status: "locked",
    });
  });

  it("con acceso muestra solo los datos públicos (criterios 3 y 4)", async () => {
    orderRepo.findOrderByTrackingToken.mockResolvedValue(storedOrder());
    const view = await getTrackingView(
      TOKEN,
      createTrackingAccess(TOKEN, SECRET),
    );
    expect(view).toEqual({
      status: "ok",
      order: {
        number: "TRU-000123",
        equipment: "Laptop · HP · Pavilion 15",
        receivedOn: "03/12/2026",
        status: "IN_PROCESS",
        statusNote: null,
        branch: {
          name: "Sucursal Centro",
          address: "Jr. Pizarro 123, Trujillo",
          whatsapp: "987654321",
          schedule: expect.stringContaining("9:00"),
        },
      },
    });
    // Criterio 5: nunca viaja el documento del titular.
    expect(JSON.stringify(view)).not.toContain("12345678");
  });

  it("en la marca sin fecha de envío: “Preparando envío…”", async () => {
    orderRepo.findOrderByTrackingToken.mockResolvedValue(
      storedOrder({ status: "ENVIADO_A_STA" }),
    );
    const view = await getTrackingView(
      TOKEN,
      createTrackingAccess(TOKEN, SECRET),
    );
    expect(view.status === "ok" && view.order.statusNote).toBe(
      STA_PENDING_NOTE,
    );
  });

  it("en la marca con fecha de envío: el equipo está en el STA", async () => {
    orderRepo.findOrderByTrackingToken.mockResolvedValue(
      storedOrder({
        status: "ENVIADO_A_STA",
        staSentAt: new Date("2026-12-04T00:00:00Z"),
      }),
    );
    const view = await getTrackingView(
      TOKEN,
      createTrackingAccess(TOKEN, SECRET),
    );
    expect(view.status === "ok" && view.order.statusNote).toBe(STA_SENT_NOTE);
  });

  it("sin modelo ni marca muestra solo el tipo de equipo", async () => {
    orderRepo.findOrderByTrackingToken.mockResolvedValue({
      ...storedOrder({ status: "LISTO_PARA_ENTREGA" }),
      brand: "",
      model: null,
    });
    const view = await getTrackingView(
      TOKEN,
      createTrackingAccess(TOKEN, SECRET),
    );
    expect(view.status === "ok" && view.order).toMatchObject({
      equipment: "Laptop",
      status: "READY",
    });
  });
});

describe("verifyTrackingDocument (HU-20)", () => {
  const headers = new Headers({ "x-forwarded-for": "203.0.113.5" });

  it("con el documento del titular devuelve un acceso válido para ese token", async () => {
    orderRepo.findOrderByTrackingToken.mockResolvedValue(storedOrder());
    const result = await verifyTrackingDocument(
      TOKEN,
      { document: "12345678" },
      headers,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(verifyTrackingAccess(result.data.access, TOKEN, SECRET)).toBe(true);
    expect(rateLimit.resetRateLimit).toHaveBeenCalledWith(
      `tracking:token:${TOKEN}`,
    );
  });

  it("con otro documento no da acceso", async () => {
    orderRepo.findOrderByTrackingToken.mockResolvedValue(storedOrder());
    await expect(
      verifyTrackingDocument(TOKEN, { document: "87654321" }, headers),
    ).resolves.toEqual({
      ok: false,
      error: DOCUMENT_MISMATCH,
      fieldErrors: { document: DOCUMENT_MISMATCH },
    });
    expect(rateLimit.resetRateLimit).not.toHaveBeenCalled();
  });

  it("cuenta los intentos por enlace y por IP", async () => {
    orderRepo.findOrderByTrackingToken.mockResolvedValue(storedOrder());
    await verifyTrackingDocument(TOKEN, { document: "87654321" }, headers);
    expect(rateLimit.hitRateLimit).toHaveBeenCalledWith(
      `tracking:token:${TOKEN}`,
      900,
    );
    expect(rateLimit.hitRateLimit).toHaveBeenCalledWith(
      "tracking:ip:203.0.113.5",
      900,
    );
  });

  it("al sexto intento en el mismo enlace bloquea, aunque el documento sea correcto", async () => {
    rateLimit.hitRateLimit.mockImplementation(async (key: string) =>
      key.startsWith("tracking:token:") ? 6 : 1,
    );
    await expect(
      verifyTrackingDocument(TOKEN, { document: "12345678" }, headers),
    ).resolves.toEqual({ ok: false, error: TOO_MANY_ATTEMPTS });
    expect(orderRepo.findOrderByTrackingToken).not.toHaveBeenCalled();
  });

  it("más de 30 intentos desde la misma IP bloquea", async () => {
    rateLimit.hitRateLimit.mockImplementation(async (key: string) =>
      key.startsWith("tracking:ip:") ? 31 : 1,
    );
    await expect(
      verifyTrackingDocument(TOKEN, { document: "12345678" }, headers),
    ).resolves.toEqual({ ok: false, error: TOO_MANY_ATTEMPTS });
  });

  it("un enlace inexistente responde “No encontramos esta orden”", async () => {
    orderRepo.findOrderByTrackingToken.mockResolvedValue(null);
    await expect(
      verifyTrackingDocument(TOKEN, { document: "12345678" }, headers),
    ).resolves.toEqual({ ok: false, error: ORDER_NOT_FOUND });
  });

  it("un token con otra forma no cuenta intentos ni consulta la base", async () => {
    await expect(
      verifyTrackingDocument("malo", { document: "12345678" }, headers),
    ).resolves.toEqual({ ok: false, error: ORDER_NOT_FOUND });
    expect(rateLimit.hitRateLimit).not.toHaveBeenCalled();
  });
});
