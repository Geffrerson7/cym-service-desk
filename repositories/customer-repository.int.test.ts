// Integración contra Postgres real (TEST_DATABASE_URL). Nunca usa la base de
// desarrollo: si TEST_DATABASE_URL no está definida, las pruebas se omiten.
import "dotenv/config";

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) {
  console.warn(
    "[customer-repository.int] TEST_DATABASE_URL no está definida: se omiten las pruebas de integración.",
  );
} else {
  // El cliente singleton (db/prisma.ts) lee DATABASE_URL al importarse.
  process.env.DATABASE_URL = testUrl;
}

const suite = testUrl ? describe : describe.skip;

suite("customer-repository: búsqueda de clientes (Postgres)", async () => {
  const { prisma } = await import("@/db/prisma");
  const repo = await import("@/repositories/customer-repository");
  const { parseCustomerSearch } = await import("@/lib/customer-search");

  // Datos únicos por ejecución para no chocar con otras pruebas.
  const marker = randomUUID().slice(0, 8);
  const dni = String(Math.floor(10_000_000 + Math.random() * 89_999_999));
  const whatsapp = `9${String(Math.floor(Math.random() * 100_000_000)).padStart(8, "0")}`;
  const ids = {
    person: "",
    company: "",
    branch: "",
    equipmentType: "",
    admin: randomUUID(),
  };
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const prefix = `C${letters[Math.floor(Math.random() * 26)]}${letters[Math.floor(Math.random() * 26)]}`;

  async function search(query: string) {
    const found = await repo.listCustomers(parseCustomerSearch(query), {
      skip: 0,
      take: 100,
    });
    return found
      .map((customer) => customer.id)
      .filter((id) => id === ids.person || id === ids.company);
  }

  beforeAll(async () => {
    ids.person = (
      await prisma.customer.create({
        data: {
          documentType: "DNI",
          documentNumber: dni,
          name: `María Pérez ${marker}`,
          whatsapp,
        },
      })
    ).id;
    ids.company = (
      await prisma.customer.create({
        data: {
          documentType: "RUC",
          documentNumber: `20${dni}1`,
          name: `Empresa ${marker} S.A.C.`,
          whatsapp: "900000001",
        },
      })
    ).id;
  });

  afterAll(async () => {
    await prisma.serviceOrder.deleteMany({ where: { customerId: ids.person } });
    if (ids.branch) await prisma.branch.delete({ where: { id: ids.branch } });
    if (ids.equipmentType) {
      await prisma.equipmentType.delete({ where: { id: ids.equipmentType } });
    }
    await prisma.user.deleteMany({ where: { id: ids.admin } });
    await prisma.customer.deleteMany({
      where: { id: { in: [ids.person, ids.company] } },
    });
  });

  it("busca por nombre sin distinguir mayúsculas", async () => {
    expect(await search(`maría pérez ${marker.toUpperCase()}`)).toEqual([
      ids.person,
    ]);
    expect(await search(marker)).toEqual([ids.company, ids.person]);
  });

  it("busca por el inicio del DNI o del RUC", async () => {
    expect(await search(dni)).toEqual([ids.person]);
    expect(await search(`20${dni}`)).toEqual([ids.company]);
  });

  it("busca por WhatsApp, también con espacios y +51", async () => {
    expect(await search(whatsapp)).toEqual([ids.person]);
    const spaced = `+51 ${whatsapp.slice(0, 3)} ${whatsapp.slice(3, 6)} ${whatsapp.slice(6)}`;
    expect(await search(spaced)).toEqual([ids.person]);
  });

  it("sin coincidencias no devuelve nada y el conteo coincide", async () => {
    const none = parseCustomerSearch(`sin-coincidencia-${marker}`);
    expect(await repo.listCustomers(none, { skip: 0, take: 10 })).toEqual([]);
    expect(await repo.countCustomers(none)).toBe(0);
  });

  it("incluye la cantidad de órdenes", async () => {
    const [found] = await repo.listCustomers(parseCustomerSearch(dni), {
      skip: 0,
      take: 1,
    });
    expect(found?._count.orders).toBe(0);
  });

  it("lista las órdenes del cliente de la más reciente a la más antigua (HU-22)", async () => {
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
    await prisma.user.create({
      data: {
        id: ids.admin,
        name: "Admin Prueba",
        email: `${ids.admin}@prueba.test`,
        role: "ADMIN_SUCURSAL",
        branchId: ids.branch,
      },
    });
    const received = ["2026-11-01T15:00:00Z", "2026-12-01T15:00:00Z"];
    for (const [index, receivedAt] of received.entries()) {
      await prisma.serviceOrder.create({
        data: {
          number: `${prefix}-${String(index + 1).padStart(6, "0")}`,
          trackingToken: randomUUID(),
          type: "SERVICE",
          status: "INGRESADO",
          receivedAt: new Date(receivedAt),
          branchId: ids.branch,
          customerId: ids.person,
          createdById: ids.admin,
          equipmentTypeId: ids.equipmentType,
          reportedFault: "Prueba",
        },
      });
    }

    expect(await repo.countCustomerOrders(ids.person)).toBe(2);
    const orders = await repo.listCustomerOrders(ids.person, {
      skip: 0,
      take: 10,
    });
    expect(orders.map((order) => order.number)).toEqual([
      `${prefix}-000002`,
      `${prefix}-000001`,
    ]);
    expect(orders[0]?.branch.name).toBe(`Prueba ${prefix}`);
    expect(await repo.countCustomerOrders(ids.company)).toBe(0);
  });

  it("actualiza solo el WhatsApp y el correo, y se ve en sus órdenes (HU-23)", async () => {
    expect(
      await repo.updateCustomerContact(ids.person, {
        whatsapp: "911222333",
        email: "nuevo@correo.pe",
      }),
    ).toBe(true);
    const order = await prisma.serviceOrder.findFirst({
      where: { customerId: ids.person },
      select: {
        customer: {
          select: { whatsapp: true, email: true, documentNumber: true },
        },
      },
    });
    expect(order?.customer).toEqual({
      whatsapp: "911222333",
      email: "nuevo@correo.pe",
      documentNumber: dni,
    });
    expect(
      await repo.updateCustomerContact("no-existe", {
        whatsapp: "911222333",
        email: null,
      }),
    ).toBe(false);
  });
});
