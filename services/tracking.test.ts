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
const quoteRepo = vi.hoisted(() => ({
  findLatestQuote: vi.fn(),
  respondToQuote: vi.fn(),
}));
vi.mock("@/repositories/order-repository", () => orderRepo);
vi.mock("@/repositories/rate-limit-repository", () => rateLimit);
vi.mock("@/repositories/quote-repository", () => quoteRepo);

const {
  ACCESS_EXPIRED,
  CHOOSE_EACH_PART,
  DEMO_TRACKING_READ_ONLY,
  DOCUMENT_MISMATCH,
  getTrackingView,
  NO_QUOTE_TO_ANSWER,
  ORDER_NOT_FOUND,
  QUOTE_ALREADY_ANSWERED,
  resolveSelections,
  respondToQuote,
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
    id: "o1",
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
  quoteRepo.findLatestQuote.mockResolvedValue(null);
  quoteRepo.respondToQuote.mockResolvedValue("ok");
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
        quote: null,
        quotePreparing: false,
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

// ── Cotización en la consulta (HU-27) ──────────────────────────

/** Imita el Prisma.Decimal que devuelve el repositorio. */
function decimal(value: string) {
  return { toFixed: (digits: number) => Number(value).toFixed(digits) };
}

function storedQuote(
  overrides: { response?: "PENDING" | "APPROVED" | "REJECTED" } = {},
) {
  const response = overrides.response ?? "PENDING";
  return {
    id: "q1",
    partsOnly: false,
    response,
    respondedAt:
      response === "PENDING" ? null : new Date("2026-12-05T14:00:00Z"),
    createdAt: new Date("2026-12-05T13:00:00Z"),
    createdBy: { name: "Recepción Centro" },
    items: [
      {
        id: "i1",
        type: "SERVICE",
        description: "Cambio de teclado",
        options: [
          {
            id: "op1",
            description: null,
            price: decimal("80.00"),
            isRecommended: true,
            isSelected: response === "APPROVED",
          },
        ],
      },
      {
        id: "i2",
        type: "PART",
        description: "Batería",
        options: [
          {
            id: "op2",
            description: "Original",
            price: decimal("250.00"),
            isRecommended: true,
            isSelected: false,
          },
          {
            id: "op3",
            description: "Genérica",
            price: decimal("120.50"),
            isRecommended: false,
            isSelected: response === "APPROVED",
          },
        ],
      },
    ],
  };
}

const waiting = () => storedOrder({ status: "ESPERANDO_APROBACION" });

describe("getTrackingView con cotización (HU-27)", () => {
  const access = () => createTrackingAccess(TOKEN, SECRET);

  it("muestra servicios, opciones con la recomendada y el total (criterio 1)", async () => {
    orderRepo.findOrderByTrackingToken.mockResolvedValue(waiting());
    quoteRepo.findLatestQuote.mockResolvedValue(storedQuote());
    const view = await getTrackingView(TOKEN, access());
    if (view.status !== "ok") throw new Error("Se esperaba la consulta.");
    expect(view.order.quote).toMatchObject({
      response: "PENDING",
      totalCents: 33000,
      approvedTotalCents: null,
      canRespond: true,
      readOnlyNote: null,
    });
    expect(view.order.quote?.items[1]?.options).toEqual([
      expect.objectContaining({ id: "op2", isRecommended: true }),
      expect.objectContaining({ id: "op3", isRecommended: false }),
    ]);
    // Nunca viaja quién la registró.
    expect(JSON.stringify(view)).not.toContain("Recepción Centro");
  });

  it("sin cotización registrada avisa que se está preparando", async () => {
    orderRepo.findOrderByTrackingToken.mockResolvedValue(waiting());
    const view = await getTrackingView(TOKEN, access());
    expect(view.status === "ok" && view.order).toMatchObject({
      quote: null,
      quotePreparing: true,
    });
  });

  it("una respondida se sigue mostrando con la opción elegida (criterio 4)", async () => {
    orderRepo.findOrderByTrackingToken.mockResolvedValue(
      storedOrder({ status: "EN_REPARACION" }),
    );
    quoteRepo.findLatestQuote.mockResolvedValue(
      storedQuote({ response: "APPROVED" }),
    );
    const view = await getTrackingView(TOKEN, access());
    expect(view.status === "ok" && view.order.quote).toMatchObject({
      response: "APPROVED",
      respondedOn: "05/12/2026",
      approvedTotalCents: 20050,
      canRespond: false,
    });
  });

  it("una pendiente fuera de Esperando aprobación no se muestra", async () => {
    orderRepo.findOrderByTrackingToken.mockResolvedValue(storedOrder());
    quoteRepo.findLatestQuote.mockResolvedValue(storedQuote());
    const view = await getTrackingView(TOKEN, access());
    expect(view.status === "ok" && view.order.quote).toBeNull();
  });

  it("en modo demo se ve, pero no se puede responder", async () => {
    vi.stubEnv("DEMO_MODE", "true");
    orderRepo.findOrderByTrackingToken.mockResolvedValue(waiting());
    quoteRepo.findLatestQuote.mockResolvedValue(storedQuote());
    const view = await getTrackingView(TOKEN, access());
    expect(view.status === "ok" && view.order.quote).toMatchObject({
      canRespond: false,
      readOnlyNote: DEMO_TRACKING_READ_ONLY,
    });
  });
});

describe("resolveSelections (HU-27, criterio 2)", () => {
  const items = [
    { options: [{ id: "op1" }] },
    { options: [{ id: "op2" }, { id: "op3" }] },
  ];

  it("toma la única opción de cada línea y la elegida en los repuestos", () => {
    expect(resolveSelections(items, ["op3"])).toEqual(["op1", "op3"]);
  });

  it("exige elegir en cada repuesto con varias opciones", () => {
    expect(resolveSelections(items, [])).toBeNull();
  });

  it("no acepta dos opciones del mismo repuesto", () => {
    expect(resolveSelections(items, ["op2", "op3"])).toBeNull();
  });

  it("no acepta opciones que no son de la cotización", () => {
    expect(resolveSelections(items, ["op3", "otra"])).toBeNull();
  });
});

describe("respondToQuote (HU-27)", () => {
  const headers = new Headers({ "x-forwarded-for": "203.0.113.5" });
  const access = () => createTrackingAccess(TOKEN, SECRET);

  beforeEach(() => {
    orderRepo.findOrderByTrackingToken.mockResolvedValue(waiting());
    quoteRepo.findLatestQuote.mockResolvedValue(storedQuote());
  });

  it("al aprobar pasa a EN_REPARACION con la opción elegida (criterios 2 y 3)", async () => {
    await expect(
      respondToQuote(
        TOKEN,
        access(),
        { decision: "APPROVE", selections: ["op3"] },
        headers,
      ),
    ).resolves.toEqual({ ok: true, data: { response: "APPROVED" } });
    expect(quoteRepo.respondToQuote).toHaveBeenCalledWith({
      orderId: "o1",
      quoteId: "q1",
      fromStatus: "ESPERANDO_APROBACION",
      toStatus: "EN_REPARACION",
      response: "APPROVED",
      selectedOptionIds: ["op1", "op3"],
      detail: expect.stringMatching(
        /^Opciones elegidas: Batería — Genérica S\/\s120\.50\. \/ Total aprobado: S\/\s200\.50$/,
      ),
      statusDetail: "El cliente aprobó la cotización desde la consulta.",
    });
  });

  it("al rechazar pasa a LISTO_PARA_ENTREGA sin elegir opciones (criterio 3)", async () => {
    await expect(
      respondToQuote(
        TOKEN,
        access(),
        { decision: "REJECT", selections: [] },
        headers,
      ),
    ).resolves.toEqual({ ok: true, data: { response: "REJECTED" } });
    expect(quoteRepo.respondToQuote).toHaveBeenCalledWith(
      expect.objectContaining({
        toStatus: "LISTO_PARA_ENTREGA",
        response: "REJECTED",
        selectedOptionIds: [],
        detail: expect.stringMatching(/^Total cotizado: S\/\s330\.00$/),
      }),
    );
  });

  it("para aprobar exige una opción por repuesto", async () => {
    await expect(
      respondToQuote(
        TOKEN,
        access(),
        { decision: "APPROVE", selections: [] },
        headers,
      ),
    ).resolves.toEqual({ ok: false, error: CHOOSE_EACH_PART });
    expect(quoteRepo.respondToQuote).not.toHaveBeenCalled();
  });

  it("sin la cookie de acceso de este enlace no responde", async () => {
    const other = createTrackingAccess(generateTrackingToken(), SECRET);
    for (const cookie of [undefined, other]) {
      await expect(
        respondToQuote(
          TOKEN,
          cookie,
          { decision: "REJECT", selections: [] },
          headers,
        ),
      ).resolves.toEqual({ ok: false, error: ACCESS_EXPIRED });
    }
    expect(quoteRepo.respondToQuote).not.toHaveBeenCalled();
  });

  it("no se puede responder dos veces (criterio 4)", async () => {
    quoteRepo.findLatestQuote.mockResolvedValue(
      storedQuote({ response: "REJECTED" }),
    );
    await expect(
      respondToQuote(
        TOKEN,
        access(),
        { decision: "APPROVE", selections: ["op2"] },
        headers,
      ),
    ).resolves.toEqual({ ok: false, error: QUOTE_ALREADY_ANSWERED });
  });

  it("si otra respuesta llegó antes, avisa que ya fue respondida", async () => {
    quoteRepo.respondToQuote.mockResolvedValue("answered");
    await expect(
      respondToQuote(
        TOKEN,
        access(),
        { decision: "REJECT", selections: [] },
        headers,
      ),
    ).resolves.toEqual({ ok: false, error: QUOTE_ALREADY_ANSWERED });
  });

  it("solo en ESPERANDO_APROBACION y con una cotización pendiente", async () => {
    orderRepo.findOrderByTrackingToken.mockResolvedValue(storedOrder());
    await expect(
      respondToQuote(
        TOKEN,
        access(),
        { decision: "REJECT", selections: [] },
        headers,
      ),
    ).resolves.toEqual({ ok: false, error: NO_QUOTE_TO_ANSWER });

    orderRepo.findOrderByTrackingToken.mockResolvedValue(waiting());
    quoteRepo.findLatestQuote.mockResolvedValue(null);
    await expect(
      respondToQuote(
        TOKEN,
        access(),
        { decision: "REJECT", selections: [] },
        headers,
      ),
    ).resolves.toEqual({ ok: false, error: NO_QUOTE_TO_ANSWER });
    expect(quoteRepo.respondToQuote).not.toHaveBeenCalled();
  });

  it("limita los intentos por enlace y por IP", async () => {
    rateLimit.hitRateLimit.mockResolvedValueOnce(11);
    await expect(
      respondToQuote(
        TOKEN,
        access(),
        { decision: "REJECT", selections: [] },
        headers,
      ),
    ).resolves.toEqual({ ok: false, error: TOO_MANY_ATTEMPTS });
    expect(rateLimit.hitRateLimit).toHaveBeenCalledWith(
      `quote:token:${TOKEN}`,
      expect.any(Number),
    );
    expect(rateLimit.hitRateLimit).toHaveBeenCalledWith(
      "quote:ip:203.0.113.5",
      expect.any(Number),
    );
    expect(quoteRepo.respondToQuote).not.toHaveBeenCalled();
  });

  it("en modo demo es de solo lectura", async () => {
    vi.stubEnv("DEMO_MODE", "true");
    await expect(
      respondToQuote(
        TOKEN,
        access(),
        { decision: "REJECT", selections: [] },
        headers,
      ),
    ).resolves.toEqual({ ok: false, error: DEMO_TRACKING_READ_ONLY });
    expect(rateLimit.hitRateLimit).not.toHaveBeenCalled();
  });
});
