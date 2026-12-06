import { beforeEach, describe, expect, it, vi } from "vitest";

import type { QuoteInput } from "@/lib/schemas/quote";
import type { SessionUser } from "@/services/auth";
import { DEMO_READ_ONLY, FORBIDDEN } from "@/services/authorization";

const repo = vi.hoisted(() => ({
  findOrderForQuote: vi.fn(),
  findLatestQuote: vi.fn(),
  saveQuote: vi.fn(),
}));
vi.mock("@/repositories/quote-repository", () => repo);

const {
  describeQuote,
  getOrderQuote,
  QUOTE_CHANGED,
  QUOTE_NOT_WAITING,
  QUOTE_PARTS_ONLY,
  saveQuote,
} = await import("@/services/quotes");

const generalAdmin: SessionUser = {
  id: "duenio",
  name: "Dueño",
  email: "duenio@cym.pe",
  role: "ADMIN_GENERAL",
  branchId: null,
  branchName: null,
  avatarUrl: null,
};
const branchAdmin: SessionUser = {
  ...generalAdmin,
  id: "recepcion",
  role: "ADMIN_SUCURSAL",
  branchId: "b1",
};
const otherBranchAdmin: SessionUser = {
  ...branchAdmin,
  id: "recepcion2",
  branchId: "b2",
};
const technician: SessionUser = {
  ...branchAdmin,
  id: "tecnico",
  role: "TECNICO",
};
const demo: SessionUser = { ...generalAdmin, id: "demo", role: "DEMO" };

/** Imita el Prisma.Decimal que devuelve el repositorio. */
function decimal(value: string) {
  return { toFixed: (digits: number) => Number(value).toFixed(digits) };
}

const waitingOrder = {
  id: "o1",
  branchId: "b1",
  technicianId: "tecnico",
  status: "ESPERANDO_APROBACION",
  originalOrderId: null,
};

const storedQuote = {
  id: "q1",
  partsOnly: false,
  response: "PENDING",
  respondedAt: null,
  createdAt: new Date("2026-12-05T15:00:00Z"),
  createdBy: { name: "Recepción" },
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
          isSelected: false,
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
          description: "Genérica",
          price: decimal("120.50"),
          isRecommended: false,
          isSelected: false,
        },
        {
          id: "op3",
          description: "Original",
          price: decimal("250.00"),
          isRecommended: true,
          isSelected: false,
        },
      ],
    },
  ],
};

const input: QuoteInput = {
  items: [
    {
      type: "SERVICE",
      description: "Cambio de teclado",
      options: [{ description: null, priceCents: 8000, isRecommended: true }],
    },
    {
      type: "PART",
      description: "Batería",
      options: [
        { description: "Original", priceCents: 25000, isRecommended: true },
        { description: "Genérica", priceCents: 12050, isRecommended: false },
      ],
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  repo.findOrderForQuote.mockResolvedValue(waitingOrder);
  repo.findLatestQuote.mockResolvedValue(null);
  repo.saveQuote.mockResolvedValue("ok");
});

describe("describeQuote", () => {
  it("lista cada línea con sus opciones, la recomendada y el total", () => {
    expect(describeQuote(input)).toMatch(
      /^Servicio: Cambio de teclado — S\/\s80\.00 \/ Repuesto: Batería — Original S\/\s250\.00 \(recomendada\), Genérica S\/\s120\.50 \/ Total: S\/\s330\.00$/,
    );
  });
});

describe("saveQuote (HU-26)", () => {
  it.each([generalAdmin, branchAdmin])(
    "$role registra una cotización nueva con su historial",
    async (user) => {
      await expect(saveQuote(user, "o1", input)).resolves.toEqual({
        ok: true,
        data: null,
      });
      expect(repo.saveQuote).toHaveBeenCalledWith({
        orderId: "o1",
        actorId: user.id,
        expectedStatus: "ESPERANDO_APROBACION",
        expectedLatestQuoteId: null,
        replaceQuoteId: null,
        partsOnly: false,
        items: [
          {
            type: "SERVICE",
            description: "Cambio de teclado",
            options: [
              { description: null, price: "80.00", isRecommended: true },
            ],
          },
          {
            type: "PART",
            description: "Batería",
            options: [
              { description: "Original", price: "250.00", isRecommended: true },
              {
                description: "Genérica",
                price: "120.50",
                isRecommended: false,
              },
            ],
          },
        ],
        detail: describeQuote(input),
      });
    },
  );

  it("corrige la cotización pendiente en vez de crear otra", async () => {
    repo.findLatestQuote.mockResolvedValue(storedQuote);
    await saveQuote(branchAdmin, "o1", input);
    expect(repo.saveQuote).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedLatestQuoteId: "q1",
        replaceQuoteId: "q1",
      }),
    );
  });

  it("si la vigente ya tiene respuesta, registra una nueva", async () => {
    repo.findLatestQuote.mockResolvedValue({
      ...storedQuote,
      response: "REJECTED",
    });
    await saveQuote(branchAdmin, "o1", input);
    expect(repo.saveQuote).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedLatestQuoteId: "q1",
        replaceQuoteId: null,
      }),
    );
  });

  it("el técnico no registra cotizaciones (decisión del cliente)", async () => {
    await expect(saveQuote(technician, "o1", input)).resolves.toEqual({
      ok: false,
      error: FORBIDDEN,
    });
    expect(repo.saveQuote).not.toHaveBeenCalled();
  });

  it("el administrador de otra sucursal no puede", async () => {
    await expect(saveQuote(otherBranchAdmin, "o1", input)).resolves.toEqual({
      ok: false,
      error: FORBIDDEN,
    });
  });

  it("la cuenta demo es de solo lectura", async () => {
    await expect(saveQuote(demo, "o1", input)).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    expect(repo.saveQuote).not.toHaveBeenCalled();
  });

  it.each(["EN_DIAGNOSTICO", "EN_REPARACION", "LISTO_PARA_ENTREGA"])(
    "no se registra con la orden en %s",
    async (status) => {
      repo.findOrderForQuote.mockResolvedValue({ ...waitingOrder, status });
      await expect(saveQuote(branchAdmin, "o1", input)).resolves.toEqual({
        ok: false,
        error: QUOTE_NOT_WAITING,
      });
      expect(repo.saveQuote).not.toHaveBeenCalled();
    },
  );

  it("en un reingreso por garantía de servicio solo acepta repuestos", async () => {
    repo.findOrderForQuote.mockResolvedValue({
      ...waitingOrder,
      originalOrderId: "o0",
    });
    await expect(saveQuote(branchAdmin, "o1", input)).resolves.toEqual({
      ok: false,
      error: QUOTE_PARTS_ONLY,
    });

    const partsOnly = { items: input.items.filter((i) => i.type === "PART") };
    await expect(saveQuote(branchAdmin, "o1", partsOnly)).resolves.toEqual({
      ok: true,
      data: null,
    });
    expect(repo.saveQuote).toHaveBeenCalledWith(
      expect.objectContaining({ partsOnly: true }),
    );
  });

  it("avisa si la orden o la cotización cambiaron mientras se editaba", async () => {
    repo.saveQuote.mockResolvedValue("changed");
    await expect(saveQuote(branchAdmin, "o1", input)).resolves.toEqual({
      ok: false,
      error: QUOTE_CHANGED,
    });
  });

  it("la orden debe existir", async () => {
    repo.findOrderForQuote.mockResolvedValue(null);
    await expect(saveQuote(branchAdmin, "o1", input)).resolves.toEqual({
      ok: false,
      error: "La orden no existe.",
    });
  });
});

describe("getOrderQuote (HU-26)", () => {
  it("muestra las líneas y el total con la opción recomendada", async () => {
    repo.findLatestQuote.mockResolvedValue(storedQuote);
    const result = await getOrderQuote(branchAdmin, "o1");
    expect(result?.quote?.totalCents).toBe(33000);
    expect(result?.quote?.items[1]?.options.map((o) => o.priceCents)).toEqual([
      12050, 25000,
    ]);
    expect(result).toEqual(
      expect.objectContaining({
        showEditor: true,
        canEdit: true,
        partsOnly: false,
        formValues: {
          items: [
            {
              type: "SERVICE",
              description: "Cambio de teclado",
              price: "80.00",
            },
            {
              type: "PART",
              description: "Batería",
              options: [
                { description: "Genérica", price: "120.50" },
                { description: "Original", price: "250.00" },
              ],
              recommendedIndex: 1,
            },
          ],
        },
      }),
    );
  });

  it("el técnico asignado la ve, pero no la edita", async () => {
    repo.findLatestQuote.mockResolvedValue(storedQuote);
    const result = await getOrderQuote(technician, "o1");
    expect(result?.quote).not.toBeNull();
    expect(result?.showEditor).toBe(false);
    expect(result?.canEdit).toBe(false);
  });

  it("DEMO ve el botón deshabilitado", async () => {
    const result = await getOrderQuote(demo, "o1");
    expect(result).toEqual(
      expect.objectContaining({
        quote: null,
        showEditor: true,
        canEdit: false,
      }),
    );
  });

  it("una cotización respondida no se precarga para corregir", async () => {
    repo.findLatestQuote.mockResolvedValue({
      ...storedQuote,
      response: "APPROVED",
    });
    repo.findOrderForQuote.mockResolvedValue({
      ...waitingOrder,
      status: "EN_REPARACION",
    });
    const result = await getOrderQuote(branchAdmin, "o1");
    expect(result).toEqual(
      expect.objectContaining({
        showEditor: false,
        canEdit: false,
        formValues: null,
      }),
    );
  });

  it("sin cotización y fuera de Esperando aprobación no hay nada que mostrar", async () => {
    repo.findOrderForQuote.mockResolvedValue({
      ...waitingOrder,
      status: "EN_DIAGNOSTICO",
    });
    await expect(getOrderQuote(branchAdmin, "o1")).resolves.toBeNull();
  });

  it("quien no puede ver la orden no ve la cotización", async () => {
    await expect(getOrderQuote(otherBranchAdmin, "o1")).resolves.toBeNull();
    expect(repo.findLatestQuote).not.toHaveBeenCalled();
  });
});
