import { beforeEach, describe, expect, it, vi } from "vitest";

import { formatPEN } from "@/lib/money";
import type { FinishWorkInput } from "@/lib/schemas/settlement";
import type { SessionUser } from "@/services/auth";
import { DEMO_READ_ONLY, FORBIDDEN } from "@/services/authorization";

const settlementRepo = vi.hoisted(() => ({
  findOrderForSettlement: vi.fn(),
  finishWork: vi.fn(),
  saveDiscardWork: vi.fn(),
}));
vi.mock("@/repositories/settlement-repository", () => settlementRepo);
const settings = vi.hoisted(() => ({
  getGlobalTariffs: vi.fn(async () => ({
    minDiagnosisFeeCents: 3000,
    managementFeeCents: 5000,
    serviceWarrantyDays: 60,
  })),
}));
vi.mock("@/services/settings", () => settings);

const {
  DISCARD_NOT_ALLOWED,
  DISCARD_UNCHANGED,
  finishWork,
  getAmountDueForTracking,
  getFinishWorkForm,
  getOrderCharges,
  getOrderSettlement,
  INVALID_EXECUTED_OPTION,
  NO_DISCARD_TO_REMOVE,
  NOT_IN_REPAIR,
  saveDiscardWork,
  SETTLEMENT_CHANGED,
} = await import("@/services/work-settlement");

const technician: SessionUser = {
  id: "t1",
  name: "Luis Técnico",
  email: "luis@cym.pe",
  role: "TECNICO",
  branchId: "b1",
  branchName: "Trujillo Centro",
  avatarUrl: null,
};
const otherTechnician: SessionUser = { ...technician, id: "t2" };
const branchAdmin: SessionUser = {
  ...technician,
  id: "recepcion",
  role: "ADMIN_SUCURSAL",
};
const general: SessionUser = {
  ...technician,
  id: "admin",
  role: "ADMIN_GENERAL",
  branchId: null,
};
const demo: SessionUser = {
  ...technician,
  id: "demo",
  role: "DEMO",
  branchId: null,
};

const decimal = (value: number) => ({
  toFixed: (digits: number) => value.toFixed(digits),
});

const approvedQuote = {
  id: "q1",
  response: "APPROVED",
  items: [
    {
      type: "SERVICE",
      description: "Cambio de pantalla",
      options: [
        { id: "s1", description: null, price: decimal(80), isSelected: true },
      ],
    },
    {
      type: "PART",
      description: "Pantalla 15.6",
      options: [
        {
          id: "p1",
          description: "Original",
          price: decimal(450),
          isSelected: false,
        },
        {
          id: "p2",
          description: "Alternativa",
          price: decimal(300),
          isSelected: true,
        },
      ],
    },
  ],
};

const inRepair = {
  id: "o1",
  number: "TRU-000001",
  status: "EN_REPARACION",
  branchId: "b1",
  technicianId: "t1",
  originalOrderId: null,
  quotes: [approvedQuote],
  events: [],
  settlementItems: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  settlementRepo.findOrderForSettlement.mockResolvedValue(inRepair);
  settlementRepo.finishWork.mockResolvedValue(true);
  settlementRepo.saveDiscardWork.mockResolvedValue(true);
});

describe("getFinishWorkForm (HU-31)", () => {
  it("con cotización aprobada: las opciones que eligió el cliente, con su precio (criterio 1)", async () => {
    await expect(getFinishWorkForm(technician, "o1")).resolves.toEqual({
      ok: true,
      data: {
        mode: "QUOTE",
        items: [
          {
            optionId: "s1",
            type: "SERVICE",
            description: "Cambio de pantalla",
            priceCents: 8000,
          },
          {
            optionId: "p2",
            type: "PART",
            description: "Pantalla 15.6 (Alternativa)",
            priceCents: 30000,
          },
        ],
      },
    });
  });

  it("sin cotización aprobada es un servicio directo (criterio 2)", async () => {
    settlementRepo.findOrderForSettlement.mockResolvedValue({
      ...inRepair,
      quotes: [],
    });
    await expect(getFinishWorkForm(technician, "o1")).resolves.toEqual({
      ok: true,
      data: { mode: "DIRECT" },
    });
  });

  it("solo el técnico asignado y en reparación", async () => {
    await expect(getFinishWorkForm(otherTechnician, "o1")).resolves.toEqual({
      ok: false,
      error: FORBIDDEN,
    });
    settlementRepo.findOrderForSettlement.mockResolvedValue({
      ...inRepair,
      status: "EN_DIAGNOSTICO",
    });
    await expect(getFinishWorkForm(technician, "o1")).resolves.toEqual({
      ok: false,
      error: NOT_IN_REPAIR,
    });
  });
});

describe("finishWork (HU-31)", () => {
  it("con cotización: guarda solo lo ejecutado, con el precio aprobado y su opción (criterios 1 y 5)", async () => {
    await expect(
      finishWork(technician, "o1", {
        mode: "QUOTE",
        detail: "Se cambió la pantalla.",
        executedOptionIds: ["p2"],
      }),
    ).resolves.toEqual({ ok: true, data: { status: "LISTO_PARA_ENTREGA" } });
    expect(settlementRepo.finishWork).toHaveBeenCalledWith({
      orderId: "o1",
      actorId: "t1",
      fromStatus: "EN_REPARACION",
      toStatus: "LISTO_PARA_ENTREGA",
      lines: [
        {
          type: "PART",
          description: "Pantalla 15.6 (Alternativa)",
          price: "300.00",
          quoteOptionId: "p2",
        },
      ],
      statusDetail: "Trabajo terminado: Se cambió la pantalla.",
      settlementDetail: `Liquidación registrada. Repuesto: Pantalla 15.6 (Alternativa) (${formatPEN(30000)}).`,
    });
  });

  it("rechaza opciones que el cliente no eligió o repetidas", async () => {
    for (const executedOptionIds of [["p1"], ["x"], ["s1", "s1"]]) {
      await expect(
        finishWork(technician, "o1", {
          mode: "QUOTE",
          detail: "x",
          executedOptionIds,
        }),
      ).resolves.toEqual({ ok: false, error: INVALID_EXECUTED_OPTION });
    }
    expect(settlementRepo.finishWork).not.toHaveBeenCalled();
  });

  it("servicio directo: guarda cada línea con su precio (criterio 2)", async () => {
    settlementRepo.findOrderForSettlement.mockResolvedValue({
      ...inRepair,
      quotes: [{ ...approvedQuote, response: "REJECTED" }],
    });
    await finishWork(technician, "o1", {
      mode: "DIRECT",
      detail: "Limpieza y cambio de pasta.",
      lines: [
        { type: "SERVICE", description: "Limpieza interna", price: 4000 },
        { type: "PART", description: "Pasta térmica", price: 0 },
      ],
    });
    expect(settlementRepo.finishWork).toHaveBeenCalledWith(
      expect.objectContaining({
        lines: [
          {
            type: "SERVICE",
            description: "Limpieza interna",
            price: "40.00",
            quoteOptionId: null,
          },
          {
            type: "PART",
            description: "Pasta térmica",
            price: "0.00",
            quoteOptionId: null,
          },
        ],
      }),
    );
  });

  it("el modo lo decide la orden: no acepta líneas libres si hay cotización aprobada", async () => {
    await expect(
      finishWork(technician, "o1", {
        mode: "DIRECT",
        detail: "x",
        lines: [{ type: "SERVICE", description: "Extra", price: 99900 }],
      }),
    ).resolves.toEqual({ ok: false, error: SETTLEMENT_CHANGED });
    expect(settlementRepo.finishWork).not.toHaveBeenCalled();
  });

  it("demo, administrador y otro técnico no pueden; si la orden cambió, se rechaza", async () => {
    const input: FinishWorkInput = {
      mode: "QUOTE",
      detail: "x",
      executedOptionIds: ["s1"],
    };
    await expect(finishWork(demo, "o1", input)).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    for (const user of [branchAdmin, otherTechnician]) {
      await expect(finishWork(user, "o1", input)).resolves.toEqual({
        ok: false,
        error: FORBIDDEN,
      });
    }
    expect(settlementRepo.finishWork).not.toHaveBeenCalled();

    settlementRepo.finishWork.mockResolvedValue(false);
    await expect(finishWork(technician, "o1", input)).resolves.toEqual({
      ok: false,
      error: SETTLEMENT_CHANGED,
    });
  });
});

describe("saveDiscardWork (HU-31, criterio 3)", () => {
  const noSolution = {
    ...inRepair,
    status: "LISTO_PARA_ENTREGA",
    quotes: [],
    events: [{ fromStatus: "EN_DIAGNOSTICO" }],
  };
  const discard = { description: "Prueba de la placa", price: 5000 };

  beforeEach(() => {
    settlementRepo.findOrderForSettlement.mockResolvedValue(noSolution);
  });

  it("en una orden sin solución registra el descarte", async () => {
    await expect(saveDiscardWork(branchAdmin, "o1", discard)).resolves.toEqual({
      ok: true,
      data: null,
    });
    expect(settlementRepo.saveDiscardWork).toHaveBeenCalledWith({
      orderId: "o1",
      actorId: "recepcion",
      expectedStatus: "LISTO_PARA_ENTREGA",
      discard: { description: "Prueba de la placa", price: "50.00" },
      detail: `Trabajo de descarte: Prueba de la placa (${formatPEN(5000)}).`,
    });
  });

  it("con la cotización rechazada también; corregirlo deja el antes en el historial", async () => {
    settlementRepo.findOrderForSettlement.mockResolvedValue({
      ...noSolution,
      events: [{ fromStatus: "ESPERANDO_APROBACION" }],
      settlementItems: [
        {
          type: "DISCARD",
          description: "Prueba de la placa",
          price: decimal(50),
        },
      ],
    });
    await saveDiscardWork(branchAdmin, "o1", { ...discard, price: 6000 });
    expect(settlementRepo.saveDiscardWork).toHaveBeenCalledWith(
      expect.objectContaining({
        detail: `Trabajo de descarte corregido. Trabajo de descarte: Prueba de la placa (${formatPEN(6000)}). Antes: Trabajo de descarte: Prueba de la placa (${formatPEN(5000)}).`,
      }),
    );
  });

  it("se puede quitar; sin cambios o sin descarte que quitar avisa", async () => {
    await expect(saveDiscardWork(branchAdmin, "o1", null)).resolves.toEqual({
      ok: false,
      error: NO_DISCARD_TO_REMOVE,
    });

    settlementRepo.findOrderForSettlement.mockResolvedValue({
      ...noSolution,
      settlementItems: [
        {
          type: "DISCARD",
          description: "Prueba de la placa",
          price: decimal(50),
        },
      ],
    });
    await expect(saveDiscardWork(branchAdmin, "o1", discard)).resolves.toEqual({
      ok: false,
      error: DISCARD_UNCHANGED,
    });
    await expect(saveDiscardWork(branchAdmin, "o1", null)).resolves.toEqual({
      ok: true,
      data: null,
    });
    expect(settlementRepo.saveDiscardWork).toHaveBeenLastCalledWith(
      expect.objectContaining({
        discard: null,
        detail: `Se quitó el trabajo de descarte. Antes: Trabajo de descarte: Prueba de la placa (${formatPEN(5000)}).`,
      }),
    );
  });

  it.each([
    ["una orden reparada", { events: [{ fromStatus: "EN_REPARACION" }] }],
    ["una orden entregada", { status: "ENTREGADO" }],
    ["un reingreso por garantía de servicio", { originalOrderId: "orig" }],
  ])("no se ofrece en %s", async (_case, change) => {
    settlementRepo.findOrderForSettlement.mockResolvedValue({
      ...noSolution,
      ...change,
    });
    await expect(saveDiscardWork(branchAdmin, "o1", discard)).resolves.toEqual({
      ok: false,
      error: DISCARD_NOT_ALLOWED,
    });
  });

  it("lo registra el administrador de la sucursal o el general; ni el técnico ni DEMO", async () => {
    await expect(saveDiscardWork(general, "o1", discard)).resolves.toEqual({
      ok: true,
      data: null,
    });
    settlementRepo.saveDiscardWork.mockClear();
    await expect(saveDiscardWork(demo, "o1", discard)).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    for (const user of [technician, { ...branchAdmin, branchId: "b9" }]) {
      await expect(saveDiscardWork(user, "o1", discard)).resolves.toEqual({
        ok: false,
        error: FORBIDDEN,
      });
    }
    expect(settlementRepo.saveDiscardWork).not.toHaveBeenCalled();
  });
});

describe("getOrderSettlement (HU-31, criterio 5)", () => {
  const createdAt = new Date("2026-12-06T15:00:00Z");
  const repaired = {
    ...inRepair,
    status: "LISTO_PARA_ENTREGA",
    events: [{ fromStatus: "EN_REPARACION" }],
    settlementItems: [
      {
        type: "SERVICE",
        description: "Cambio de pantalla",
        price: decimal(80),
        createdAt,
        createdBy: { name: "Luis Técnico" },
      },
    ],
  };

  it("muestra lo registrado con quién y cuándo a quien ve la orden", async () => {
    settlementRepo.findOrderForSettlement.mockResolvedValue(repaired);
    await expect(getOrderSettlement(branchAdmin, "o1")).resolves.toEqual({
      lines: [
        {
          type: "SERVICE",
          typeLabel: "Servicio",
          description: "Cambio de pantalla",
          priceCents: 8000,
          createdByName: "Luis Técnico",
          createdAt,
        },
      ],
      discard: null,
      showDiscard: false,
      canEditDiscard: false,
    });
    await expect(
      getOrderSettlement({ ...branchAdmin, branchId: "b9" }, "o1"),
    ).resolves.toBeNull();
  });

  it("sin solución: el administrador ve el panel para registrar el descarte; DEMO deshabilitado; el técnico no", async () => {
    settlementRepo.findOrderForSettlement.mockResolvedValue({
      ...repaired,
      events: [{ fromStatus: "EN_DIAGNOSTICO" }],
      settlementItems: [],
    });
    await expect(getOrderSettlement(branchAdmin, "o1")).resolves.toEqual({
      lines: [],
      discard: null,
      showDiscard: true,
      canEditDiscard: true,
    });
    await expect(getOrderSettlement(demo, "o1")).resolves.toMatchObject({
      showDiscard: true,
      canEditDiscard: false,
    });
    await expect(getOrderSettlement(technician, "o1")).resolves.toBeNull();
  });
});

describe("getOrderCharges y getAmountDueForTracking (HU-32)", () => {
  const ready = {
    ...inRepair,
    status: "LISTO_PARA_ENTREGA",
    staResolution: null,
    staQuoteAmount: null,
    staQuoteResponse: null,
    diagnosisFeeOverride: null,
    managementFeeOverride: null,
    events: [{ fromStatus: "EN_DIAGNOSTICO" }],
    settlementItems: [],
  };

  it("sin solución cobra el diagnóstico global; con ajuste de la orden, ese (criterio 2)", async () => {
    settlementRepo.findOrderForSettlement.mockResolvedValue(ready);
    await expect(getOrderCharges(branchAdmin, "o1")).resolves.toEqual({
      status: "ready",
      caseLabel: "Equipo sin solución",
      lines: [{ concept: "Diagnóstico", amountCents: 3000 }],
      totalCents: 3000,
    });

    settlementRepo.findOrderForSettlement.mockResolvedValue({
      ...ready,
      diagnosisFeeOverride: decimal(0),
    });
    await expect(getAmountDueForTracking("o1")).resolves.toBe(0);
  });

  it("falla de usuario cobra la gestión de la orden (criterio 4)", async () => {
    settlementRepo.findOrderForSettlement.mockResolvedValue({
      ...ready,
      status: "LISTO_ENTREGA_GARANTIA",
      staResolution: "USER_FAULT",
      managementFeeOverride: decimal(80),
      events: [],
    });
    await expect(getOrderCharges(branchAdmin, "o1")).resolves.toEqual({
      status: "ready",
      caseLabel: "Falla de usuario según la marca",
      lines: [{ concept: "Gestión de garantía", amountCents: 8000 }],
      totalCents: 8000,
    });
  });

  it("orden terminada sin lo ejecutado: avisa que falta; el cliente no ve monto", async () => {
    settlementRepo.findOrderForSettlement.mockResolvedValue({
      ...ready,
      events: [{ fromStatus: "EN_REPARACION" }],
    });
    await expect(getOrderCharges(branchAdmin, "o1")).resolves.toEqual({
      status: "missing",
    });
    await expect(getAmountDueForTracking("o1")).resolves.toBeNull();
  });

  it("en proceso no hay liquidación; el técnico y otras sucursales no la ven", async () => {
    settlementRepo.findOrderForSettlement.mockResolvedValue({
      ...ready,
      status: "EN_REPARACION",
    });
    await expect(getOrderCharges(branchAdmin, "o1")).resolves.toBeNull();

    settlementRepo.findOrderForSettlement.mockResolvedValue(ready);
    await expect(getOrderCharges(technician, "o1")).resolves.toBeNull();
    await expect(
      getOrderCharges({ ...branchAdmin, branchId: "b9" }, "o1"),
    ).resolves.toBeNull();
    await expect(getOrderCharges(demo, "o1")).resolves.toMatchObject({
      status: "ready",
    });
  });
});
