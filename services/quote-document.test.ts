import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@/services/auth";
import type { PublicOrder } from "@/services/tracking";

const orderRepo = vi.hoisted(() => ({ findOrderForQuoteDocument: vi.fn() }));
vi.mock("@/repositories/order-repository", () => orderRepo);

const quoteRepo = vi.hoisted(() => ({ findLatestQuote: vi.fn() }));
vi.mock("@/repositories/quote-repository", () => quoteRepo);

const tracking = vi.hoisted(() => ({
  brandQuoteAmounts: vi.fn(),
  getTrackingView: vi.fn(),
}));
vi.mock("@/services/tracking", () => tracking);

const { getPublicQuoteDocument, getStaffQuoteDocument } =
  await import("@/services/quote-document");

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
const otherTechnician: SessionUser = { ...technician, id: "tecnico2" };
const demo: SessionUser = { ...generalAdmin, id: "demo", role: "DEMO" };

/** Imita el Prisma.Decimal que devuelve el repositorio. */
function decimal(value: string) {
  return { toFixed: (digits: number) => Number(value).toFixed(digits) };
}

const order = {
  id: "o1",
  number: "TRU-000123",
  branchId: "b1",
  technicianId: "tecnico",
  trackingToken: "token-largo",
  brand: "HP",
  model: "Pavilion 15",
  serialNumber: "SN123",
  staQuoteAmount: null,
  staQuoteResponse: null,
  staQuoteRespondedAt: null,
  diagnosisFeeOverride: null,
  managementFeeOverride: null,
  equipmentType: { name: "Laptop" },
  customer: {
    name: "Rosa Quispe",
    documentType: "DNI",
    documentNumber: "12345678",
  },
  branch: {
    name: "Trujillo Centro",
    address: "Av. España 123",
    whatsapp: "987654321",
    openingSchedule: [{ day: 1, opens: "09:00", closes: "18:00" }],
  },
};

const storedQuote = {
  id: "q1",
  partsOnly: false,
  response: "APPROVED",
  // 23:30 del 6 de diciembre en Lima ya es el 7 en UTC.
  respondedAt: new Date("2026-12-07T04:30:00Z"),
  createdAt: new Date("2026-12-05T15:00:00Z"),
  createdBy: { name: "Recepción" },
  items: [
    {
      id: "i1",
      type: "PART",
      description: "Batería",
      options: [
        {
          id: "op1",
          description: "Genérica",
          price: decimal("120.50"),
          isRecommended: false,
          isSelected: true,
        },
        {
          id: "op2",
          description: "Original",
          price: decimal("250.00"),
          isRecommended: true,
          isSelected: false,
        },
      ],
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  orderRepo.findOrderForQuoteDocument.mockResolvedValue(order);
  quoteRepo.findLatestQuote.mockResolvedValue(storedQuote);
  tracking.brandQuoteAmounts.mockResolvedValue({
    repairCents: 30000,
    managementCents: 5000,
    approveTotalCents: 35000,
    rejectTotalCents: 5000,
  });
});

describe("getStaffQuoteDocument (cotización imprimible del personal)", () => {
  it("arma la hoja con el cliente, el equipo y la cotización", async () => {
    const result = await getStaffQuoteDocument(branchAdmin, "o1");
    if (result.status !== "ok") throw new Error(result.status);
    expect(result.trackingPath).toBe("/seguimiento/token-largo");
    expect(result.document).toEqual({
      orderNumber: "TRU-000123",
      equipment: "Laptop · HP · Pavilion 15 · N.° de serie SN123",
      branch: {
        name: "Trujillo Centro",
        address: "Av. España 123",
        whatsapp: "987654321",
        schedule: expect.any(String),
      },
      customer: {
        nameLabel: expect.any(String),
        name: "Rosa Quispe",
        documentType: "DNI",
        documentNumber: "12345678",
      },
      storeQuote: {
        issuedOn: "05/12/2026",
        response: "APPROVED",
        respondedOn: "06/12/2026",
        items: [
          {
            id: "i1",
            type: "PART",
            description: "Batería",
            options: [
              {
                id: "op1",
                description: "Genérica",
                priceCents: 12050,
                isRecommended: false,
                isSelected: true,
              },
              {
                id: "op2",
                description: "Original",
                priceCents: 25000,
                isRecommended: true,
                isSelected: false,
              },
            ],
          },
        ],
        totalCents: 25000,
        approvedTotalCents: 12050,
      },
      brandQuote: null,
    });
  });

  it("incluye la cotización de la marca con los montos del servidor", async () => {
    orderRepo.findOrderForQuoteDocument.mockResolvedValue({
      ...order,
      staQuoteAmount: decimal("300.00"),
      staQuoteResponse: "PENDING",
    });
    quoteRepo.findLatestQuote.mockResolvedValue(null);
    const result = await getStaffQuoteDocument(generalAdmin, "o1");
    if (result.status !== "ok") throw new Error(result.status);
    expect(result.document.storeQuote).toBeNull();
    expect(result.document.brandQuote).toEqual({
      response: "PENDING",
      respondedOn: null,
      repairCents: 30000,
      managementCents: 5000,
      approveTotalCents: 35000,
      rejectTotalCents: 5000,
    });
  });

  it("sin cotizaciones devuelve la hoja vacía (la pantalla lo avisa)", async () => {
    quoteRepo.findLatestQuote.mockResolvedValue(null);
    const result = await getStaffQuoteDocument(branchAdmin, "o1");
    if (result.status !== "ok") throw new Error(result.status);
    expect(result.document.storeQuote).toBeNull();
    expect(result.document.brandQuote).toBeNull();
  });

  it("el técnico asignado la ve, pero sin el enlace de seguimiento", async () => {
    const result = await getStaffQuoteDocument(technician, "o1");
    expect(result.status).toBe("ok");
    expect(result.status === "ok" && result.trackingPath).toBeNull();
  });

  it("DEMO la ve como el administrador general", async () => {
    const result = await getStaffQuoteDocument(demo, "o1");
    expect(result.status).toBe("ok");
  });

  it.each([otherBranchAdmin, otherTechnician])(
    "$id no puede verla",
    async (user) => {
      await expect(getStaffQuoteDocument(user, "o1")).resolves.toEqual({
        status: "forbidden",
      });
      expect(quoteRepo.findLatestQuote).not.toHaveBeenCalled();
    },
  );

  it("orden inexistente", async () => {
    orderRepo.findOrderForQuoteDocument.mockResolvedValue(null);
    await expect(getStaffQuoteDocument(generalAdmin, "x")).resolves.toEqual({
      status: "not_found",
    });
  });
});

describe("getPublicQuoteDocument (cotización imprimible del cliente)", () => {
  it.each([{ status: "not-found" }, { status: "locked" }])(
    "sin acceso no arma la hoja ($status)",
    async (view) => {
      tracking.getTrackingView.mockResolvedValue(view);
      await expect(
        getPublicQuoteDocument("token-largo", undefined),
      ).resolves.toEqual(view);
    },
  );

  it("usa lo que muestra la consulta y nunca los datos del titular", async () => {
    const publicOrder: PublicOrder = {
      number: "TRU-000123",
      equipment: "Laptop · HP",
      receivedOn: "05/12/2026",
      status: "WAITING_APPROVAL",
      statusNote: null,
      branch: {
        name: "Trujillo Centro",
        address: "Av. España 123",
        whatsapp: "987654321",
        schedule: "Lun 09:00–18:00",
      },
      quote: {
        issuedOn: "05/12/2026",
        response: "PENDING",
        respondedOn: null,
        items: [],
        totalCents: 8000,
        approvedTotalCents: null,
        canRespond: true,
        readOnlyNote: null,
      },
      quotePreparing: false,
      brandQuote: null,
      amountDueCents: null,
    };
    tracking.getTrackingView.mockResolvedValue({
      status: "ok",
      order: publicOrder,
    });
    const result = await getPublicQuoteDocument("token-largo", "cookie");
    expect(tracking.getTrackingView).toHaveBeenCalledWith(
      "token-largo",
      "cookie",
    );
    expect(result).toEqual({
      status: "ok",
      document: {
        orderNumber: "TRU-000123",
        equipment: "Laptop · HP",
        branch: publicOrder.branch,
        customer: null,
        storeQuote: {
          issuedOn: "05/12/2026",
          response: "PENDING",
          respondedOn: null,
          items: [],
          totalCents: 8000,
          approvedTotalCents: null,
        },
        brandQuote: null,
      },
    });
  });
});
