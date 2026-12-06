import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@/services/auth";
import { DEMO_READ_ONLY, FORBIDDEN } from "@/services/authorization";

const repo = vi.hoisted(() => ({
  findTariffs: vi.fn(),
  updateTariffs: vi.fn(),
  listRecentTariffChanges: vi.fn(),
}));
vi.mock("@/repositories/settings-repository", () => repo);

const {
  getGlobalTariffs,
  getTariffSettings,
  MISSING_SETTINGS,
  TARIFFS_CHANGED,
  updateTariffs,
} = await import("@/services/settings");

const admin: SessionUser = {
  id: "admin",
  name: "Dueño",
  email: "duenio@cym.pe",
  role: "ADMIN_GENERAL",
  branchId: null,
  branchName: null,
  avatarUrl: null,
};
const demo: SessionUser = { ...admin, id: "demo", role: "DEMO" };
const branchAdmin: SessionUser = {
  ...admin,
  id: "sucursal",
  role: "ADMIN_SUCURSAL",
  branchId: "b1",
};
const technician: SessionUser = {
  ...branchAdmin,
  id: "tecnico",
  role: "TECNICO",
};

/** Imita el Prisma.Decimal que devuelve el repositorio. */
function decimal(value: string) {
  return { toFixed: (digits: number) => Number(value).toFixed(digits) };
}

const updatedAt = new Date("2026-12-01T15:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  repo.findTariffs.mockResolvedValue({
    minDiagnosisFee: decimal("35.00"),
    managementFee: decimal("50.00"),
    serviceWarrantyDays: 60,
    updatedAt,
  });
  repo.updateTariffs.mockResolvedValue(true);
  repo.listRecentTariffChanges.mockResolvedValue([]);
});

const current = {
  minDiagnosisFeeCents: 3500,
  managementFeeCents: 5000,
  serviceWarrantyDays: 60,
};

describe("getGlobalTariffs (HU-25)", () => {
  it("lee las tarifas vigentes en céntimos", async () => {
    await expect(getGlobalTariffs()).resolves.toEqual(current);
  });

  it("falla si el seed no creó la configuración", async () => {
    repo.findTariffs.mockResolvedValue(null);
    await expect(getGlobalTariffs()).rejects.toThrow(MISSING_SETTINGS);
  });
});

describe("getTariffSettings (HU-25)", () => {
  it.each([admin, demo])("$role ve la pantalla", async (user) => {
    repo.listRecentTariffChanges.mockResolvedValue([
      {
        id: "c1",
        detail: "Monto de gestión: de S/ 40.00 a S/ 50.00.",
        createdAt: updatedAt,
        actor: { name: "Dueño" },
      },
    ]);
    await expect(getTariffSettings(user)).resolves.toEqual({
      tariffs: current,
      recentChanges: [
        {
          id: "c1",
          actorName: "Dueño",
          createdAt: updatedAt,
          detail: "Monto de gestión: de S/ 40.00 a S/ 50.00.",
        },
      ],
    });
  });

  it.each([branchAdmin, technician])("$role no tiene acceso", async (user) => {
    await expect(getTariffSettings(user)).resolves.toBeNull();
    expect(repo.findTariffs).not.toHaveBeenCalled();
  });
});

describe("updateTariffs (HU-25)", () => {
  const input = {
    minDiagnosisFeeCents: 4000,
    managementFeeCents: 5000,
    serviceWarrantyDays: 90,
  };

  it("el administrador general guarda y registra solo lo que cambió", async () => {
    await expect(updateTariffs(admin, input)).resolves.toEqual({
      ok: true,
      data: { changed: true },
    });
    expect(repo.updateTariffs).toHaveBeenCalledWith({
      actorId: "admin",
      expectedUpdatedAt: updatedAt,
      minDiagnosisFee: "40.00",
      managementFee: "50.00",
      serviceWarrantyDays: 90,
      detail: expect.stringMatching(
        /^Tarifa mínima de diagnóstico: de S\/\s35\.00 a S\/\s40\.00\. \/ Garantía de servicio: de 60 a 90 días\.$/,
      ),
    });
  });

  it("acepta S/ 0 en ambos montos", async () => {
    const result = await updateTariffs(admin, {
      ...current,
      minDiagnosisFeeCents: 0,
      managementFeeCents: 0,
    });
    expect(result.ok).toBe(true);
    expect(repo.updateTariffs).toHaveBeenCalledWith(
      expect.objectContaining({
        minDiagnosisFee: "0.00",
        managementFee: "0.00",
      }),
    );
  });

  it("no escribe nada si los valores son los mismos", async () => {
    await expect(updateTariffs(admin, current)).resolves.toEqual({
      ok: true,
      data: { changed: false },
    });
    expect(repo.updateTariffs).not.toHaveBeenCalled();
  });

  it("avisa si la configuración cambió mientras se editaba", async () => {
    repo.updateTariffs.mockResolvedValue(false);
    await expect(updateTariffs(admin, input)).resolves.toEqual({
      ok: false,
      error: TARIFFS_CHANGED,
    });
  });

  it("la cuenta demo es de solo lectura", async () => {
    await expect(updateTariffs(demo, input)).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    expect(repo.updateTariffs).not.toHaveBeenCalled();
  });

  it.each([branchAdmin, technician])(
    "$role no puede cambiar las tarifas",
    async (user) => {
      await expect(updateTariffs(user, input)).resolves.toEqual({
        ok: false,
        error: FORBIDDEN,
      });
      expect(repo.findTariffs).not.toHaveBeenCalled();
      expect(repo.updateTariffs).not.toHaveBeenCalled();
    },
  );
});
