// Integración contra Postgres real (TEST_DATABASE_URL). Nunca usa la base de
// desarrollo: si TEST_DATABASE_URL no está definida, las pruebas se omiten.
import "dotenv/config";

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) {
  console.warn(
    "[order-draft-repository.int] TEST_DATABASE_URL no está definida: se omiten las pruebas de integración.",
  );
} else {
  // El cliente singleton (db/prisma.ts) lee DATABASE_URL al importarse.
  process.env.DATABASE_URL = testUrl;
}

const suite = testUrl ? describe : describe.skip;

suite("order-draft-repository (Postgres)", async () => {
  const { prisma } = await import("@/db/prisma");
  const drafts = await import("@/repositories/order-draft-repository");
  const orders = await import("@/repositories/order-repository");

  // Prefijos de prueba únicos (3 letras) para no chocar con otros datos.
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const pick = () => letters[Math.floor(Math.random() * 26)];
  const prefixes = [`X${pick()}${pick()}`, `Y${pick()}${pick()}`];
  const ids = {
    branchA: "",
    branchB: "",
    equipmentType: "",
    admin: randomUUID(),
  };
  const dni = String(Math.floor(10_000_000 + Math.random() * 89_999_999));
  const now = new Date();
  const since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  function draftData(branchId: string | null) {
    return {
      kind: "NEW_ORDER" as const,
      branchId,
      originalOrderId: null,
      data: { name: "Cliente Prueba" },
      customerName: "Cliente Prueba",
      documentNumber: dni,
      equipment: "Laptop",
      actorId: ids.admin,
    };
  }

  beforeAll(async () => {
    await prisma.branch.deleteMany({ where: { prefix: { in: prefixes } } });
    const [branchA, branchB] = await Promise.all(
      prefixes.map((prefix) =>
        prisma.branch.create({
          data: {
            name: `Prueba ${prefix}`,
            prefix,
            address: "—",
            whatsapp: "900000000",
          },
        }),
      ),
    );
    ids.branchA = branchA?.id ?? "";
    ids.branchB = branchB?.id ?? "";
    ids.equipmentType = (
      await prisma.equipmentType.create({
        data: { name: `Prueba ${randomUUID()}` },
      })
    ).id;
    await prisma.user.create({
      data: {
        id: ids.admin,
        name: "Admin Prueba",
        email: `${ids.admin}@prueba.test`,
        role: "ADMIN_GENERAL",
      },
    });
  });

  afterAll(async () => {
    // Cada prueba limpia sus propios datos.
    await prisma.orderDraft.deleteMany({ where: { createdById: ids.admin } });
    const created = await prisma.serviceOrder.findMany({
      where: { createdById: ids.admin },
      select: { id: true },
    });
    const orderIds = created.map((order) => order.id);
    await prisma.orderEvent.deleteMany({
      where: { orderId: { in: orderIds } },
    });
    await prisma.serviceOrder.deleteMany({ where: { id: { in: orderIds } } });
    await prisma.customer.deleteMany({ where: { documentNumber: dni } });
    await prisma.user.deleteMany({ where: { id: ids.admin } });
    await prisma.equipmentType.deleteMany({ where: { id: ids.equipmentType } });
    await prisma.branch.deleteMany({ where: { prefix: { in: prefixes } } });
  });

  it("cada sucursal ve solo sus borradores; sin sucursal se ven todos", async () => {
    const a = await drafts.createDraft(draftData(ids.branchA));
    const b = await drafts.createDraft(draftData(ids.branchB));

    const inA = await drafts.listDrafts(
      { branchId: ids.branchA, since },
      { skip: 0, take: 50 },
    );
    expect(inA.map((draft) => draft.id)).toContain(a.id);
    expect(inA.map((draft) => draft.id)).not.toContain(b.id);
    expect(await drafts.findDraft(b.id, { branchId: ids.branchA, since })).toBe(
      null,
    );
    expect(
      await drafts.findDraft(b.id, { branchId: null, since }),
    ).not.toBeNull();
  });

  it("un borrador vencido no se ve y deleteExpiredDrafts lo borra", async () => {
    const old = await drafts.createDraft(draftData(ids.branchA));
    // Último cambio hace 8 días.
    await prisma.$executeRaw`UPDATE "order_draft" SET "updatedAt" = now() - interval '8 days' WHERE id = ${old.id}`;

    expect(await drafts.findDraft(old.id, { branchId: null, since })).toBe(
      null,
    );
    await drafts.deleteExpiredDrafts(since);
    expect(await prisma.orderDraft.count({ where: { id: old.id } })).toBe(0);
  });

  it("al registrar la orden, el borrador se elimina en la misma transacción", async () => {
    const draft = await drafts.createDraft(draftData(ids.branchA));
    await orders.createServiceOrder({
      branchId: ids.branchA,
      createdById: ids.admin,
      type: "SERVICE",
      status: "INGRESADO",
      trackingToken: randomUUID(),
      customer: {
        documentType: "DNI",
        documentNumber: dni,
        name: "Cliente Prueba",
        whatsapp: "987654321",
        email: null,
      },
      equipmentTypeId: ids.equipmentType,
      brand: null,
      model: null,
      serialNumber: null,
      reportedFault: "Prueba de integración",
      accessories: [],
      accessoriesOther: null,
      physicalConditions: [],
      physicalNotes: null,
      photoPublicIds: [],
      receivedAt: new Date(),
      warranty: null,
      statusChange: null,
      draftId: draft.id,
    });
    expect(await prisma.orderDraft.count({ where: { id: draft.id } })).toBe(0);
  });

  it("si la orden falla, el borrador no se pierde (se revierte todo)", async () => {
    const draft = await drafts.createDraft(draftData(ids.branchA));
    await expect(
      orders.createServiceOrder({
        branchId: ids.branchA,
        createdById: ids.admin,
        type: "SERVICE",
        status: "INGRESADO",
        trackingToken: randomUUID(),
        customer: {
          documentType: "DNI",
          documentNumber: dni,
          name: "Cliente Prueba",
          whatsapp: "987654321",
          email: null,
        },
        // Tipo de equipo inexistente: la orden no se puede crear.
        equipmentTypeId: "no-existe",
        brand: null,
        model: null,
        serialNumber: null,
        reportedFault: "Prueba de integración",
        accessories: [],
        accessoriesOther: null,
        physicalConditions: [],
        physicalNotes: null,
        photoPublicIds: [],
        receivedAt: new Date(),
        warranty: null,
        statusChange: null,
        draftId: draft.id,
      }),
    ).rejects.toThrow();
    expect(await prisma.orderDraft.count({ where: { id: draft.id } })).toBe(1);
  });
});
