// Integración contra Postgres real (TEST_DATABASE_URL). Nunca usa la base de
// desarrollo: si TEST_DATABASE_URL no está definida, las pruebas se omiten.
import "dotenv/config";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) {
  console.warn(
    "[branch-repository.int] TEST_DATABASE_URL no está definida: se omiten las pruebas de integración.",
  );
} else {
  // El cliente singleton (db/prisma.ts) lee DATABASE_URL al importarse.
  process.env.DATABASE_URL = testUrl;
}

const suite = testUrl ? describe : describe.skip;

suite("branch-repository: búsqueda por nombre (Postgres)", async () => {
  const { prisma } = await import("@/db/prisma");
  const repo = await import("@/repositories/branch-repository");

  // Prefijos propios de esta prueba (3 letras, únicos) para no chocar con otros datos.
  const branches = [
    { prefix: "QZA", name: "Prueba Busqueda Centro" },
    { prefix: "QZB", name: "Prueba Busqueda Norte" },
    { prefix: "QZC", name: "Prueba Busqueda Centro Dos" },
  ];

  beforeAll(async () => {
    await prisma.branch.deleteMany({
      where: { prefix: { in: branches.map((branch) => branch.prefix) } },
    });
    for (const branch of branches) {
      await prisma.branch.create({
        data: {
          ...branch,
          address: "Calle de prueba 1",
          whatsapp: "900000000",
        },
      });
    }
  });

  afterAll(async () => {
    await prisma.branch.deleteMany({
      where: { prefix: { in: branches.map((branch) => branch.prefix) } },
    });
  });

  it("cuenta y lista solo las que contienen el texto, sin importar mayúsculas", async () => {
    expect(await repo.countBranches("busqueda centro")).toBe(2);
    const page = await repo.listBranchesWithStaffCount({
      skip: 0,
      take: 10,
      query: "BUSQUEDA CENTRO",
    });
    expect(page.map((branch) => branch.prefix)).toEqual(["QZA", "QZC"]);
  });

  it("sin búsqueda incluye todas", async () => {
    const total = await repo.countBranches();
    expect(total).toBeGreaterThanOrEqual(branches.length);
  });

  it("sin coincidencias devuelve cero", async () => {
    expect(await repo.countBranches("prueba busqueda sur")).toBe(0);
  });
});
