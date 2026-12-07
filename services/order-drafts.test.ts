import { beforeEach, describe, expect, it, vi } from "vitest";

import { DRAFT_EMPTY, newOrderDraftSchema } from "@/lib/schemas/order-draft";
import type { SessionUser } from "@/services/auth";
import { DEMO_READ_ONLY, FORBIDDEN } from "@/services/authorization";

const repo = vi.hoisted(() => ({
  countDrafts: vi.fn(),
  listDrafts: vi.fn(),
  findDraft: vi.fn(),
  deleteExpiredDrafts: vi.fn(),
  createDraft: vi.fn(),
  updateDraft: vi.fn(),
  deleteDraft: vi.fn(),
  findEquipmentTypeName: vi.fn(),
  findActiveBranchId: vi.fn(),
  findReentryOriginal: vi.fn(),
}));
vi.mock("@/repositories/order-draft-repository", () => repo);

const {
  DRAFT_NOT_FOUND,
  DRAFT_ORIGINAL_UNAVAILABLE,
  deleteOrderDraft,
  draftCutoff,
  getOrderDraftForForm,
  listOrderDrafts,
  saveOrderDraft,
  usableDraftId,
} = await import("@/services/order-drafts");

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
const technician: SessionUser = {
  ...branchAdmin,
  id: "tecnico",
  role: "TECNICO",
};
const demo: SessionUser = { ...generalAdmin, id: "demo", role: "DEMO" };

// Lunes 7 de diciembre de 2026, 10:00 en Lima.
const NOW = new Date("2026-12-07T15:00:00Z");
const SINCE = new Date("2026-11-30T15:00:00Z");

const emptyValues = newOrderDraftSchema.parse({});

beforeEach(() => {
  vi.clearAllMocks();
  repo.countDrafts.mockResolvedValue(0);
  repo.listDrafts.mockResolvedValue([]);
  repo.findDraft.mockResolvedValue(null);
  repo.createDraft.mockResolvedValue({ id: "d-nuevo" });
  repo.updateDraft.mockResolvedValue(true);
  repo.deleteDraft.mockResolvedValue(true);
  repo.findEquipmentTypeName.mockResolvedValue({ name: "Laptop" });
  repo.findActiveBranchId.mockResolvedValue({ id: "b2" });
  repo.findReentryOriginal.mockResolvedValue({
    id: "o1",
    status: "ENTREGADO",
    brand: "Asus",
    model: "TUF",
    equipmentType: { name: "Laptop" },
    customer: { name: "Rosa Quispe", documentNumber: "45678912" },
  });
});

describe("vencimiento (7 días sin cambios)", () => {
  it("un borrador vence 7 días después de su último cambio", () => {
    expect(draftCutoff(NOW)).toEqual(SINCE);
  });

  it("el listado borra los vencidos e informa hasta cuándo vale cada uno", async () => {
    repo.countDrafts.mockResolvedValue(1);
    repo.listDrafts.mockResolvedValue([
      {
        id: "d1",
        kind: "NEW_ORDER",
        customerName: "Rosa",
        documentNumber: "45678912",
        equipment: "Laptop · HP",
        createdAt: NOW,
        // 23:30 del 6 de diciembre en Lima (ya es 7 en UTC).
        updatedAt: new Date("2026-12-07T04:30:00Z"),
        branch: { name: "Centro" },
        originalOrder: null,
        updatedBy: { name: "Recepción" },
      },
    ]);
    const result = await listOrderDrafts(generalAdmin, 1, NOW);
    expect(repo.deleteExpiredDrafts).toHaveBeenCalledWith(SINCE);
    // 6 + 7 días = 13 de diciembre en Lima.
    expect(result?.items[0]?.expiresOn).toBe("13/12/2026");
    expect(result?.items[0]?.branchName).toBe("Centro");
  });
});

describe("quién ve los borradores", () => {
  it.each([generalAdmin, demo])(
    "$role ve los de todas las sucursales",
    async (user) => {
      await listOrderDrafts(user, 1, NOW);
      expect(repo.countDrafts).toHaveBeenCalledWith({
        branchId: null,
        since: SINCE,
      });
    },
  );

  it("el administrador de sucursal ve solo los de la suya", async () => {
    await listOrderDrafts(branchAdmin, 1, NOW);
    expect(repo.countDrafts).toHaveBeenCalledWith({
      branchId: "b1",
      since: SINCE,
    });
  });

  it("el técnico no ve borradores", async () => {
    await expect(listOrderDrafts(technician, 1, NOW)).resolves.toBeNull();
    expect(repo.countDrafts).not.toHaveBeenCalled();
  });

  it("DEMO no puede continuar un borrador", async () => {
    await expect(getOrderDraftForForm(demo, "d1", NOW)).resolves.toBeNull();
    expect(repo.findDraft).not.toHaveBeenCalled();
  });
});

describe("saveOrderDraft (orden nueva)", () => {
  const values = {
    ...emptyValues,
    branchId: "b2",
    documentNumber: "45678912",
    name: "Rosa Quispe",
    equipmentTypeId: "t1",
    brand: "HP",
  };

  it("crea el borrador con su resumen para el listado", async () => {
    await expect(
      saveOrderDraft(generalAdmin, { kind: "NEW_ORDER", values }, NOW),
    ).resolves.toEqual({ ok: true, data: { id: "d-nuevo" } });
    expect(repo.createDraft).toHaveBeenCalledWith({
      kind: "NEW_ORDER",
      branchId: "b2",
      originalOrderId: null,
      data: values,
      customerName: "Rosa Quispe",
      documentNumber: "45678912",
      equipment: "Laptop · HP",
      actorId: "duenio",
    });
  });

  it("el administrador de sucursal siempre guarda en la suya (no en la del navegador)", async () => {
    await saveOrderDraft(branchAdmin, { kind: "NEW_ORDER", values }, NOW);
    expect(repo.createDraft).toHaveBeenCalledWith(
      expect.objectContaining({ branchId: "b1" }),
    );
    expect(repo.findActiveBranchId).not.toHaveBeenCalled();
  });

  it("una sucursal inexistente o desactivada queda sin elegir", async () => {
    repo.findActiveBranchId.mockResolvedValue(null);
    await saveOrderDraft(generalAdmin, { kind: "NEW_ORDER", values }, NOW);
    expect(repo.createDraft).toHaveBeenCalledWith(
      expect.objectContaining({ branchId: null }),
    );
  });

  it("no guarda un formulario vacío", async () => {
    await expect(
      saveOrderDraft(
        generalAdmin,
        { kind: "NEW_ORDER", values: emptyValues },
        NOW,
      ),
    ).resolves.toEqual({ ok: false, error: DRAFT_EMPTY });
    expect(repo.createDraft).not.toHaveBeenCalled();
  });

  it("actualiza el borrador que se está continuando", async () => {
    repo.findDraft.mockResolvedValue({ id: "d1", kind: "NEW_ORDER" });
    await expect(
      saveOrderDraft(
        branchAdmin,
        { kind: "NEW_ORDER", draftId: "d1", values },
        NOW,
      ),
    ).resolves.toEqual({ ok: true, data: { id: "d1" } });
    expect(repo.findDraft).toHaveBeenCalledWith("d1", {
      branchId: "b1",
      since: SINCE,
    });
    expect(repo.updateDraft).toHaveBeenCalled();
    expect(repo.createDraft).not.toHaveBeenCalled();
  });

  it("si el borrador ya no existe (venció o lo eliminaron), lo avisa", async () => {
    await expect(
      saveOrderDraft(
        branchAdmin,
        { kind: "NEW_ORDER", draftId: "d1", values },
        NOW,
      ),
    ).resolves.toEqual({ ok: false, error: DRAFT_NOT_FOUND });
  });

  it.each([
    [demo, DEMO_READ_ONLY],
    [technician, FORBIDDEN],
  ])("$role no puede guardar borradores", async (user, error) => {
    await expect(
      saveOrderDraft(user, { kind: "NEW_ORDER", values }, NOW),
    ).resolves.toEqual({ ok: false, error });
    expect(repo.createDraft).not.toHaveBeenCalled();
  });
});

describe("saveOrderDraft (reingreso)", () => {
  const values = {
    branchId: "",
    reportedFault: "Vuelve a calentarse",
    accessories: [],
    accessoriesOther: "",
    physicalConditions: [],
    physicalNotes: "",
  };

  it("toma el cliente y el equipo de la orden original para el listado", async () => {
    await saveOrderDraft(
      branchAdmin,
      { kind: "REENTRY", originalOrderId: "o1", values },
      NOW,
    );
    expect(repo.createDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "REENTRY",
        branchId: "b1",
        originalOrderId: "o1",
        customerName: "Rosa Quispe",
        documentNumber: "45678912",
        equipment: "Laptop · Asus · TUF",
      }),
    );
  });

  it("no guarda si la orden original ya no está entregada", async () => {
    repo.findReentryOriginal.mockResolvedValue({
      id: "o1",
      status: "EN_REPARACION",
      brand: null,
      model: null,
      equipmentType: { name: "Laptop" },
      customer: { name: "Rosa", documentNumber: "45678912" },
    });
    await expect(
      saveOrderDraft(
        branchAdmin,
        { kind: "REENTRY", originalOrderId: "o1", values },
        NOW,
      ),
    ).resolves.toEqual({ ok: false, error: DRAFT_ORIGINAL_UNAVAILABLE });
  });
});

describe("deleteOrderDraft", () => {
  it("elimina dentro de su sucursal", async () => {
    await expect(deleteOrderDraft(branchAdmin, "d1", NOW)).resolves.toEqual({
      ok: true,
      data: null,
    });
    expect(repo.deleteDraft).toHaveBeenCalledWith("d1", {
      branchId: "b1",
      since: SINCE,
    });
  });

  it("DEMO no elimina", async () => {
    await expect(deleteOrderDraft(demo, "d1", NOW)).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    expect(repo.deleteDraft).not.toHaveBeenCalled();
  });

  it("si ya no existía, lo avisa", async () => {
    repo.deleteDraft.mockResolvedValue(false);
    await expect(deleteOrderDraft(generalAdmin, "d1", NOW)).resolves.toEqual({
      ok: false,
      error: DRAFT_NOT_FOUND,
    });
  });
});

describe("usableDraftId (registrar la orden desde un borrador)", () => {
  it("devuelve el borrador si es del mismo tipo y el usuario lo puede usar", async () => {
    repo.findDraft.mockResolvedValue({ id: "d1", kind: "NEW_ORDER" });
    await expect(
      usableDraftId(branchAdmin, "d1", "NEW_ORDER", NOW),
    ).resolves.toBe("d1");
  });

  it("ignora un borrador de otro tipo, ajeno o inexistente", async () => {
    repo.findDraft.mockResolvedValue({ id: "d1", kind: "REENTRY" });
    await expect(
      usableDraftId(branchAdmin, "d1", "NEW_ORDER", NOW),
    ).resolves.toBeNull();
    repo.findDraft.mockResolvedValue(null);
    await expect(
      usableDraftId(branchAdmin, "d1", "NEW_ORDER", NOW),
    ).resolves.toBeNull();
    await expect(
      usableDraftId(branchAdmin, undefined, "NEW_ORDER", NOW),
    ).resolves.toBeNull();
  });
});
