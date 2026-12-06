// Integración contra Postgres real (TEST_DATABASE_URL). Nunca usa la base de
// desarrollo: si TEST_DATABASE_URL no está definida, las pruebas se omiten.
import "dotenv/config";

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { QuoteLineData } from "@/repositories/quote-repository";

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) {
  console.warn(
    "[quote-repository.int] TEST_DATABASE_URL no está definida: se omiten las pruebas de integración.",
  );
} else {
  // El cliente singleton (db/prisma.ts) lee DATABASE_URL al importarse.
  process.env.DATABASE_URL = testUrl;
}

const suite = testUrl ? describe : describe.skip;

suite("quote-repository: cotización de la orden (Postgres)", async () => {
  const { prisma } = await import("@/db/prisma");
  const repo = await import("@/repositories/quote-repository");

  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const prefix = `Q${letters[Math.floor(Math.random() * 26)]}${letters[Math.floor(Math.random() * 26)]}`;
  const ids = {
    branch: "",
    equipmentType: "",
    customer: "",
    order: "",
    admin: randomUUID(),
  };

  const firstItems: QuoteLineData[] = [
    {
      type: "SERVICE",
      description: "Cambio de teclado",
      options: [{ description: null, price: "80.00", isRecommended: true }],
    },
    {
      type: "PART",
      description: "Batería",
      options: [
        { description: "Original", price: "250.00", isRecommended: true },
        { description: "Genérica", price: "120.50", isRecommended: false },
        { description: "Usada", price: "60.00", isRecommended: false },
      ],
    },
  ];

  function save(overrides: Partial<Parameters<typeof repo.saveQuote>[0]>) {
    return repo.saveQuote({
      orderId: ids.order,
      actorId: ids.admin,
      expectedStatus: "ESPERANDO_APROBACION",
      expectedLatestQuoteId: null,
      replaceQuoteId: null,
      partsOnly: false,
      items: firstItems,
      detail: "Cotización de prueba",
      ...overrides,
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
    await prisma.user.create({
      data: {
        id: ids.admin,
        name: "Admin Prueba",
        email: `${ids.admin}@prueba.test`,
        role: "ADMIN_SUCURSAL",
        branchId: ids.branch,
      },
    });
    ids.order = (
      await prisma.serviceOrder.create({
        data: {
          number: `${prefix}-000001`,
          trackingToken: randomUUID(),
          type: "SERVICE",
          status: "ESPERANDO_APROBACION",
          branchId: ids.branch,
          customerId: ids.customer,
          createdById: ids.admin,
          equipmentTypeId: ids.equipmentType,
          reportedFault: "Prueba",
        },
      })
    ).id;
  });

  afterAll(async () => {
    await prisma.quote.deleteMany({ where: { orderId: ids.order } });
    await prisma.orderEvent.deleteMany({ where: { orderId: ids.order } });
    await prisma.serviceOrder.deleteMany({ where: { branchId: ids.branch } });
    await prisma.customer.deleteMany({ where: { id: ids.customer } });
    await prisma.user.deleteMany({ where: { id: ids.admin } });
    await prisma.equipmentType.deleteMany({ where: { id: ids.equipmentType } });
    await prisma.branch.deleteMany({ where: { id: ids.branch } });
    await prisma.$disconnect();
  });

  async function quoteEvents() {
    return prisma.orderEvent.findMany({
      where: {
        orderId: ids.order,
        type: { in: ["QUOTE_CREATED", "QUOTE_UPDATED"] },
      },
      orderBy: { createdAt: "asc" },
      select: { type: true, detail: true },
    });
  }

  it("registra la cotización con sus líneas en orden y el historial", async () => {
    await expect(save({})).resolves.toBe("ok");

    const quote = await repo.findLatestQuote(ids.order);
    expect(quote?.response).toBe("PENDING");
    expect(quote?.items.map((item) => item.description)).toEqual([
      "Cambio de teclado",
      "Batería",
    ]);
    expect(
      quote?.items[1]?.options.map((option) => [
        option.description,
        option.price.toFixed(2),
        option.isRecommended,
      ]),
    ).toEqual([
      ["Original", "250.00", true],
      ["Genérica", "120.50", false],
      ["Usada", "60.00", false],
    ]);
    await expect(quoteEvents()).resolves.toEqual([
      { type: "QUOTE_CREATED", detail: "Cotización de prueba" },
    ]);
  });

  it("no escribe nada si la cotización vigente no es la que se leyó", async () => {
    await expect(save({ expectedLatestQuoteId: null })).resolves.toBe(
      "changed",
    );
    expect(await prisma.quote.count({ where: { orderId: ids.order } })).toBe(1);
  });

  it("corrige la pendiente reemplazando sus líneas", async () => {
    const latest = await repo.findLatestQuote(ids.order);
    if (!latest) throw new Error("Falta la cotización.");

    await expect(
      save({
        expectedLatestQuoteId: latest.id,
        replaceQuoteId: latest.id,
        items: [
          {
            type: "PART",
            description: "Pantalla",
            options: [
              { description: null, price: "300.00", isRecommended: true },
            ],
          },
        ],
        detail: "Corrección",
      }),
    ).resolves.toBe("ok");

    const corrected = await repo.findLatestQuote(ids.order);
    expect(corrected?.id).toBe(latest.id);
    expect(corrected?.items.map((item) => item.description)).toEqual([
      "Pantalla",
    ]);
    expect(
      await prisma.quoteOption.count({
        where: { item: { quoteId: latest.id } },
      }),
    ).toBe(1);
    await expect(quoteEvents()).resolves.toEqual([
      { type: "QUOTE_CREATED", detail: "Cotización de prueba" },
      { type: "QUOTE_UPDATED", detail: "Corrección" },
    ]);
  });

  it("no corrige una cotización que el cliente ya respondió", async () => {
    const latest = await repo.findLatestQuote(ids.order);
    if (!latest) throw new Error("Falta la cotización.");
    await prisma.quote.update({
      where: { id: latest.id },
      data: { response: "REJECTED", respondedAt: new Date() },
    });

    await expect(
      save({ expectedLatestQuoteId: latest.id, replaceQuoteId: latest.id }),
    ).resolves.toBe("changed");
    await expect(
      save({ expectedLatestQuoteId: latest.id, replaceQuoteId: null }),
    ).resolves.toBe("ok");
    expect(await prisma.quote.count({ where: { orderId: ids.order } })).toBe(2);
  });

  it("no escribe nada si la orden ya no espera aprobación", async () => {
    await prisma.serviceOrder.update({
      where: { id: ids.order },
      data: { status: "EN_REPARACION" },
    });
    const latest = await repo.findLatestQuote(ids.order);
    await expect(
      save({ expectedLatestQuoteId: latest?.id ?? null }),
    ).resolves.toBe("changed");
    expect(await prisma.quote.count({ where: { orderId: ids.order } })).toBe(2);
  });

  it("la respuesta del cliente cambia el estado, marca la opción y deja el historial sin usuario (HU-27)", async () => {
    await prisma.serviceOrder.update({
      where: { id: ids.order },
      data: { status: "ESPERANDO_APROBACION" },
    });
    const previous = await repo.findLatestQuote(ids.order);
    await expect(
      save({ expectedLatestQuoteId: previous?.id ?? null }),
    ).resolves.toBe("ok");
    const quote = await repo.findLatestQuote(ids.order);
    if (!quote) throw new Error("Falta la cotización.");
    const [service, part] = quote.items;
    const generic = part?.options.find((o) => o.description === "Genérica");
    const serviceOption = service?.options[0];
    if (!generic || !serviceOption) throw new Error("Faltan opciones.");

    const respond = () =>
      repo.respondToQuote({
        orderId: ids.order,
        quoteId: quote.id,
        fromStatus: "ESPERANDO_APROBACION",
        toStatus: "EN_REPARACION",
        response: "APPROVED",
        selectedOptionIds: [serviceOption.id, generic.id],
        detail: "Aprobada en prueba",
        statusDetail: "El cliente aprobó la cotización desde la consulta.",
      });

    await expect(respond()).resolves.toBe("ok");
    const order = await prisma.serviceOrder.findUnique({
      where: { id: ids.order },
      select: { status: true },
    });
    expect(order?.status).toBe("EN_REPARACION");
    const answered = await repo.findLatestQuote(ids.order);
    expect(answered?.response).toBe("APPROVED");
    expect(answered?.respondedAt).not.toBeNull();
    expect(
      answered?.items.flatMap((item) =>
        item.options.filter((o) => o.isSelected).map((o) => o.id),
      ),
    ).toEqual([serviceOption.id, generic.id]);
    const events = await prisma.orderEvent.findMany({
      where: {
        orderId: ids.order,
        type: { in: ["QUOTE_APPROVED", "STATUS_CHANGED"] },
      },
      select: { type: true, actorId: true, fromStatus: true, toStatus: true },
    });
    expect(events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "QUOTE_APPROVED", actorId: null }),
        {
          type: "STATUS_CHANGED",
          actorId: null,
          fromStatus: "ESPERANDO_APROBACION",
          toStatus: "EN_REPARACION",
        },
      ]),
    );

    // Ya no espera aprobación: no se escribe nada.
    await expect(respond()).resolves.toBe("changed");

    // Aunque la orden volviera a esperar, la cotización ya respondida no se
    // vuelve a responder y el cambio de estado se deshace.
    await prisma.serviceOrder.update({
      where: { id: ids.order },
      data: { status: "ESPERANDO_APROBACION" },
    });
    await expect(respond()).resolves.toBe("answered");
    const after = await prisma.serviceOrder.findUnique({
      where: { id: ids.order },
      select: { status: true },
    });
    expect(after?.status).toBe("ESPERANDO_APROBACION");
    expect(
      await prisma.orderEvent.count({
        where: { orderId: ids.order, type: "QUOTE_APPROVED" },
      }),
    ).toBe(1);
  });
});
