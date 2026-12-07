// Integración contra Postgres real (TEST_DATABASE_URL). Nunca usa la base de
// desarrollo: si TEST_DATABASE_URL no está definida, las pruebas se omiten.
import "dotenv/config";

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) {
  console.warn(
    "[settings-repository.int] TEST_DATABASE_URL no está definida: se omiten las pruebas de integración.",
  );
} else {
  // El cliente singleton (db/prisma.ts) lee DATABASE_URL al importarse.
  process.env.DATABASE_URL = testUrl;
}

const suite = testUrl ? describe : describe.skip;

suite("settings-repository: tarifas globales (Postgres)", async () => {
  const { prisma } = await import("@/db/prisma");
  const repo = await import("@/repositories/settings-repository");

  const adminId = randomUUID();
  /** Valores previos para dejar la base como estaba (null = no existía). */
  let original: {
    minDiagnosisFee: string;
    managementFee: string;
    serviceWarrantyDays: number;
  } | null = null;

  beforeAll(async () => {
    const existing = await prisma.settings.findUnique({ where: { id: 1 } });
    if (existing) {
      original = {
        minDiagnosisFee: existing.minDiagnosisFee.toFixed(2),
        managementFee: existing.managementFee.toFixed(2),
        serviceWarrantyDays: existing.serviceWarrantyDays,
      };
    } else {
      await prisma.settings.create({
        data: { id: 1, minDiagnosisFee: "0.00", managementFee: "0.00" },
      });
    }
    await prisma.user.create({
      data: {
        id: adminId,
        name: "Dueño Prueba",
        email: `${adminId}@prueba.test`,
        role: "ADMIN_GENERAL",
      },
    });
  });

  afterAll(async () => {
    await prisma.settingsChange.deleteMany({ where: { actorId: adminId } });
    await prisma.user.deleteMany({ where: { id: adminId } });
    if (original) {
      await prisma.settings.update({ where: { id: 1 }, data: original });
    } else {
      await prisma.settings.deleteMany({ where: { id: 1 } });
    }
  });

  it("guarda las tarifas y su entrada en el historial", async () => {
    const before = await repo.findTariffs();
    if (!before) throw new Error("Falta la configuración de prueba.");

    const saved = await repo.updateTariffs({
      actorId: adminId,
      expectedUpdatedAt: before.updatedAt,
      minDiagnosisFee: "35.50",
      managementFee: "0.00",
      serviceWarrantyDays: 75,
      detail: "Prueba de integración",
    });
    expect(saved).toBe(true);

    const after = await repo.findTariffs();
    expect(after?.minDiagnosisFee.toFixed(2)).toBe("35.50");
    expect(after?.managementFee.toFixed(2)).toBe("0.00");
    expect(after?.serviceWarrantyDays).toBe(75);
    expect(after?.updatedAt.getTime()).toBeGreaterThan(
      before.updatedAt.getTime(),
    );

    const changes = await prisma.settingsChange.findMany({
      where: { actorId: adminId },
    });
    expect(changes).toEqual([
      expect.objectContaining({
        type: "TARIFFS_UPDATED",
        detail: "Prueba de integración",
      }),
    ]);
  });

  it("no guarda nada si las tarifas cambiaron desde que se leyeron", async () => {
    const before = await repo.findTariffs();
    const saved = await repo.updateTariffs({
      actorId: adminId,
      expectedUpdatedAt: new Date("2000-01-01T00:00:00Z"),
      minDiagnosisFee: "99.00",
      managementFee: "99.00",
      serviceWarrantyDays: 5,
      detail: "No debe guardarse",
    });
    expect(saved).toBe(false);
    expect(await repo.findTariffs()).toEqual(before);
    expect(
      await prisma.settingsChange.count({
        where: { actorId: adminId, detail: "No debe guardarse" },
      }),
    ).toBe(0);
  });

  it("lista los cambios recientes con el nombre de quien los hizo", async () => {
    const changes = await repo.listRecentTariffChanges(5);
    expect(changes[0]).toEqual(
      expect.objectContaining({
        detail: "Prueba de integración",
        actor: { name: "Dueño Prueba" },
      }),
    );
  });
});

suite("settings-repository: marca (Postgres)", async () => {
  const { prisma } = await import("@/db/prisma");
  const repo = await import("@/repositories/settings-repository");

  const adminId = randomUUID();
  let original: {
    logoPublicId: string | null;
    iconPublicId: string | null;
    showBrandName: boolean;
  } | null = null;

  beforeAll(async () => {
    const existing = await prisma.settings.findUnique({ where: { id: 1 } });
    if (existing) {
      original = {
        logoPublicId: existing.logoPublicId,
        iconPublicId: existing.iconPublicId,
        showBrandName: existing.showBrandName,
      };
      await prisma.settings.update({
        where: { id: 1 },
        data: { logoPublicId: null, iconPublicId: null, showBrandName: true },
      });
    } else {
      await prisma.settings.create({
        data: { id: 1, minDiagnosisFee: "0.00", managementFee: "0.00" },
      });
    }
    await prisma.user.create({
      data: {
        id: adminId,
        name: "Dueño Marca",
        email: `${adminId}@prueba.test`,
        role: "ADMIN_GENERAL",
      },
    });
  });

  afterAll(async () => {
    await prisma.settingsChange.deleteMany({ where: { actorId: adminId } });
    await prisma.user.deleteMany({ where: { id: adminId } });
    if (original) {
      await prisma.settings.update({ where: { id: 1 }, data: original });
    } else {
      await prisma.settings.deleteMany({ where: { id: 1 } });
    }
  });

  it("cambia el logo, devuelve el anterior y lo registra", async () => {
    const first = await repo.replaceLogo({
      actorId: adminId,
      logoPublicId: "cym/brand/uno",
      detail: "Logo uno",
    });
    expect(first).toEqual({ previous: null });

    const second = await repo.replaceLogo({
      actorId: adminId,
      logoPublicId: "cym/brand/dos",
      detail: "Logo dos",
    });
    expect(second).toEqual({ previous: "cym/brand/uno" });
    expect((await repo.findBrand())?.logoPublicId).toBe("cym/brand/dos");
  });

  it("restaurar deja el logo en null y lo registra como LOGO_RESTORED", async () => {
    const restored = await repo.replaceLogo({
      actorId: adminId,
      logoPublicId: null,
      detail: "Restaurado",
    });
    expect(restored).toEqual({ previous: "cym/brand/dos" });
    expect((await repo.findBrand())?.logoPublicId).toBeNull();

    const types = await prisma.settingsChange.findMany({
      where: { actorId: adminId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { type: true },
    });
    expect(types.map((change) => change.type)).toEqual([
      "LOGO_UPDATED",
      "LOGO_UPDATED",
      "LOGO_RESTORED",
    ]);
  });

  it("el interruptor del nombre solo escribe si cambia", async () => {
    expect(
      await repo.updateShowBrandName({
        actorId: adminId,
        showBrandName: true,
        detail: "Sin cambio",
      }),
    ).toBe(false);
    expect(
      await repo.updateShowBrandName({
        actorId: adminId,
        showBrandName: false,
        detail: "Ocultó el nombre",
      }),
    ).toBe(true);
    expect((await repo.findBrand())?.showBrandName).toBe(false);
    expect(
      await prisma.settingsChange.count({
        where: { actorId: adminId, detail: "Sin cambio" },
      }),
    ).toBe(0);
  });

  it("cambia y restaura el ícono con su propio tipo de historial", async () => {
    expect(
      await repo.replaceIcon({
        actorId: adminId,
        iconPublicId: "cym/brand/icono",
        detail: "Ícono nuevo",
      }),
    ).toEqual({ previous: null });
    expect((await repo.findBrand())?.iconPublicId).toBe("cym/brand/icono");

    expect(
      await repo.replaceIcon({
        actorId: adminId,
        iconPublicId: null,
        detail: "Ícono restaurado",
      }),
    ).toEqual({ previous: "cym/brand/icono" });
    expect((await repo.findBrand())?.iconPublicId).toBeNull();

    const icons = await prisma.settingsChange.findMany({
      where: {
        actorId: adminId,
        type: { in: ["ICON_UPDATED", "ICON_RESTORED"] },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { type: true },
    });
    expect(icons.map((change) => change.type)).toEqual([
      "ICON_UPDATED",
      "ICON_RESTORED",
    ]);
  });

  it("lista solo los cambios de la marca", async () => {
    const changes = await repo.listRecentBrandChanges(10);
    expect(changes.every((change) => change.type !== "TARIFFS_UPDATED")).toBe(
      true,
    );
    expect(changes[0]).toEqual(
      expect.objectContaining({
        type: "ICON_RESTORED",
        detail: "Ícono restaurado",
        actor: { name: "Dueño Marca" },
      }),
    );
  });
});
