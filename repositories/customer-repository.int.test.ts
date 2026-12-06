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
  const ids = { person: "", company: "" };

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
});
