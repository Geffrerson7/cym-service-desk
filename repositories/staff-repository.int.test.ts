// Integración contra Postgres real (TEST_DATABASE_URL). Nunca usa la base de
// desarrollo: si TEST_DATABASE_URL no está definida, las pruebas se omiten.
import "dotenv/config";

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { OrderStatus } from "@/generated/prisma/enums";

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) {
  console.warn(
    "[staff-repository.int] TEST_DATABASE_URL no está definida: se omiten las pruebas de integración.",
  );
} else {
  // El cliente singleton (db/prisma.ts) lee DATABASE_URL al importarse.
  process.env.DATABASE_URL = testUrl;
}

const suite = testUrl ? describe : describe.skip;

suite("staff-repository: carga de los técnicos (Postgres)", async () => {
  const { prisma } = await import("@/db/prisma");
  const repo = await import("@/repositories/staff-repository");
  const { FINAL_STATUS_LIST } = await import("@/services/order-state-machine");

  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const prefix = `W${letters[Math.floor(Math.random() * 26)]}${letters[Math.floor(Math.random() * 26)]}`;
  const ids = {
    branch: "",
    equipmentType: "",
    customer: "",
    admin: randomUUID(),
    busy: randomUUID(),
    free: randomUUID(),
    inactive: randomUUID(),
  };

  async function order(technicianId: string, status: OrderStatus, n: number) {
    await prisma.serviceOrder.create({
      data: {
        number: `${prefix}-${String(n).padStart(6, "0")}`,
        trackingToken: randomUUID(),
        type: "SERVICE",
        status,
        branchId: ids.branch,
        customerId: ids.customer,
        createdById: ids.admin,
        technicianId,
        equipmentTypeId: ids.equipmentType,
        reportedFault: "Prueba",
      },
    });
  }

  beforeAll(async () => {
    await prisma.branch.deleteMany({ where: { prefix } });
    ids.branch = (
      await prisma.branch.create({
        data: {
          name: `Prueba ${prefix}`,
          prefix,
          address: "—",
          whatsapp: "900000000",
        },
      })
    ).id;
    ids.equipmentType = (
      await prisma.equipmentType.create({
        data: { name: `Prueba ${randomUUID()}` },
      })
    ).id;
    ids.customer = (
      await prisma.customer.create({
        data: {
          documentType: "DNI",
          documentNumber: String(
            Math.floor(10_000_000 + Math.random() * 89_999_999),
          ),
          name: "Cliente Prueba",
          whatsapp: "987654321",
        },
      })
    ).id;
    const base = { branchId: ids.branch, role: "TECNICO" as const };
    await prisma.user.createMany({
      data: [
        {
          id: ids.admin,
          name: "Admin Prueba",
          email: `${ids.admin}@prueba.test`,
          role: "ADMIN_SUCURSAL",
          branchId: ids.branch,
        },
        {
          ...base,
          id: ids.busy,
          name: "A Técnico Ocupado",
          email: `${ids.busy}@prueba.test`,
        },
        {
          ...base,
          id: ids.free,
          name: "B Técnico Libre",
          email: `${ids.free}@prueba.test`,
        },
        {
          ...base,
          id: ids.inactive,
          name: "C Técnico Inactivo",
          email: `${ids.inactive}@prueba.test`,
          isActive: false,
        },
      ],
    });
    // Ocupado: 2 activas + 1 entregada + 1 cerrada con nota de crédito.
    await order(ids.busy, "EN_DIAGNOSTICO", 1);
    await order(ids.busy, "ESPERANDO_APROBACION", 2);
    await order(ids.busy, "ENTREGADO", 3);
    await order(ids.busy, "CERRADO_NOTA_CREDITO", 4);
    // Libre: solo una entregada.
    await order(ids.free, "ENTREGADO", 5);
  });

  afterAll(async () => {
    await prisma.serviceOrder.deleteMany({ where: { branchId: ids.branch } });
    await prisma.customer.deleteMany({ where: { id: ids.customer } });
    await prisma.user.deleteMany({
      where: {
        id: { in: [ids.admin, ids.busy, ids.free, ids.inactive] },
      },
    });
    await prisma.equipmentType.deleteMany({ where: { id: ids.equipmentType } });
    await prisma.branch.deleteMany({ where: { id: ids.branch } });
    await prisma.$disconnect();
  });

  it("cuenta solo las órdenes activas de los técnicos activos (HU-11, criterio 1)", async () => {
    await expect(repo.countActiveTechnicians(ids.branch)).resolves.toBe(2);
    const workload = await repo.listTechnicianWorkload(
      ids.branch,
      FINAL_STATUS_LIST,
      { skip: 0, take: 10 },
    );
    expect(
      workload.map(({ name, activeOrders }) => ({ name, activeOrders })),
    ).toEqual([
      { name: "A Técnico Ocupado", activeOrders: 2 },
      { name: "B Técnico Libre", activeOrders: 0 },
    ]);
  });

  it("el detalle trae solo las órdenes activas, paginadas (HU-11, criterio 2)", async () => {
    const technician = await repo.findTechnicianWithActiveCount(
      ids.busy,
      FINAL_STATUS_LIST,
    );
    expect(technician?.activeOrders).toBe(2);
    const orders = await repo.listTechnicianActiveOrders(
      ids.busy,
      FINAL_STATUS_LIST,
      {},
      { skip: 0, take: 10 },
    );
    expect(orders.map((o) => o.status)).toEqual([
      "EN_DIAGNOSTICO",
      "ESPERANDO_APROBACION",
    ]);
    const second = await repo.listTechnicianActiveOrders(
      ids.busy,
      FINAL_STATUS_LIST,
      {},
      { skip: 1, take: 1 },
    );
    expect(second.map((o) => o.status)).toEqual(["ESPERANDO_APROBACION"]);

    // Filtros: estado, un estado final (no trae nada) y rango de ingreso.
    await expect(
      repo.countTechnicianActiveOrders(ids.busy, FINAL_STATUS_LIST, {
        status: "ESPERANDO_APROBACION",
      }),
    ).resolves.toBe(1);
    await expect(
      repo.countTechnicianActiveOrders(ids.busy, FINAL_STATUS_LIST, {
        status: "ENTREGADO",
      }),
    ).resolves.toBe(0);
    const now = Date.now();
    await expect(
      repo.countTechnicianActiveOrders(ids.busy, FINAL_STATUS_LIST, {
        receivedFrom: new Date(now - 60 * 60 * 1000),
        receivedBefore: new Date(now + 60 * 60 * 1000),
      }),
    ).resolves.toBe(2);
    await expect(
      repo.countTechnicianActiveOrders(ids.busy, FINAL_STATUS_LIST, {
        receivedBefore: new Date(now - 24 * 60 * 60 * 1000),
      }),
    ).resolves.toBe(0);
  });

  it("el selector de asignación muestra la misma carga (HU-11, criterio 3)", async () => {
    const options = await repo.listActiveTechnicians(
      ids.branch,
      FINAL_STATUS_LIST,
    );
    expect(options).toEqual([
      { id: ids.busy, name: "A Técnico Ocupado", activeOrders: 2 },
      { id: ids.free, name: "B Técnico Libre", activeOrders: 0 },
    ]);
  });
});
