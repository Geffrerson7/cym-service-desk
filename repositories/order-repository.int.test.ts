// Integración contra Postgres real (TEST_DATABASE_URL). Nunca usa la base de
// desarrollo: si TEST_DATABASE_URL no está definida, las pruebas se omiten.
import "dotenv/config";

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { NewServiceOrder } from "@/repositories/order-repository";

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) {
  console.warn(
    "[order-repository.int] TEST_DATABASE_URL no está definida: se omiten las pruebas de integración.",
  );
} else {
  // El cliente singleton (db/prisma.ts) lee DATABASE_URL al importarse.
  process.env.DATABASE_URL = testUrl;
}

const suite = testUrl ? describe : describe.skip;

suite("order-repository (Postgres)", async () => {
  const { prisma } = await import("@/db/prisma");
  const repo = await import("@/repositories/order-repository");

  // Prefijo de prueba único (3 letras) para no chocar con otros datos.
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const prefix = `Q${letters[Math.floor(Math.random() * 26)]}${letters[Math.floor(Math.random() * 26)]}`;
  const ids = {
    branch: "",
    equipmentType: "",
    admin: randomUUID(),
    technician: randomUUID(),
  };
  /** Números de documento creados, para limpiarlos al final. */
  const documents: string[] = [];

  function newOrder(dni: string): NewServiceOrder {
    documents.push(dni);
    return {
      branchId: ids.branch,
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
    };
  }

  function randomDni() {
    return String(Math.floor(10_000_000 + Math.random() * 89_999_999));
  }

  beforeAll(async () => {
    await prisma.branch.deleteMany({ where: { prefix } });
    const branch = await prisma.branch.create({
      data: {
        name: `Prueba ${prefix}`,
        prefix,
        address: "—",
        whatsapp: "900000000",
      },
    });
    ids.branch = branch.id;
    const equipmentType = await prisma.equipmentType.create({
      data: { name: `Prueba ${randomUUID()}` },
    });
    ids.equipmentType = equipmentType.id;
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
          id: ids.technician,
          name: "Técnico Prueba",
          email: `${ids.technician}@prueba.test`,
          role: "TECNICO",
          branchId: ids.branch,
        },
      ],
    });
  });

  afterAll(async () => {
    // Cada prueba limpia sus propios datos.
    const where = { branchId: ids.branch };
    await prisma.orderEvent.deleteMany({ where: { order: where } });
    await prisma.orderPhoto.deleteMany({ where: { order: where } });
    await prisma.settlementItem.deleteMany({ where: { order: where } });
    await prisma.quote.deleteMany({ where: { order: where } });
    await prisma.serviceOrder.deleteMany({ where });
    await prisma.customer.deleteMany({
      where: { documentNumber: { in: documents } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [ids.admin, ids.technician] } },
    });
    await prisma.equipmentType.deleteMany({ where: { id: ids.equipmentType } });
    await prisma.branch.deleteMany({ where: { id: ids.branch } });
    await prisma.$disconnect();
  });

  it("órdenes simultáneas de la misma sucursal nunca repiten número (HU-04, criterio 2)", async () => {
    const created = await Promise.all(
      Array.from({ length: 8 }, () =>
        repo.createServiceOrder(newOrder(randomDni())),
      ),
    );
    const numbers = created.map((order) => order.number).sort();
    expect(new Set(numbers).size).toBe(8);
    expect(numbers).toEqual(
      Array.from(
        { length: 8 },
        (_, i) => `${prefix}-${String(i + 1).padStart(6, "0")}`,
      ),
    );
    const branch = await prisma.branch.findUniqueOrThrow({
      where: { id: ids.branch },
      select: { orderCounter: true },
    });
    expect(branch.orderCounter).toBe(8);
  });

  it("un DNI existente reutiliza el cliente y solo actualiza WhatsApp y correo", async () => {
    const dni = randomDni();
    await repo.createServiceOrder(newOrder(dni));
    await repo.createServiceOrder({
      ...newOrder(dni),
      customer: {
        documentType: "DNI",
        documentNumber: dni,
        name: "Otro Nombre",
        whatsapp: "911222333",
        email: "c@prueba.test",
      },
    });
    const customers = await prisma.customer.findMany({
      where: { documentNumber: dni },
    });
    expect(customers).toHaveLength(1);
    expect(customers[0]).toMatchObject({
      name: "Cliente Prueba",
      whatsapp: "911222333",
      email: "c@prueba.test",
    });
  });

  it("registra un cliente empresa con RUC y razón social", async () => {
    // RUC de prueba con dígito verificador válido y prefijo de empresa (20).
    const ruc = "20601030013";
    await prisma.customer.deleteMany({
      where: { documentType: "RUC", documentNumber: ruc },
    });
    documents.push(ruc);
    await repo.createServiceOrder({
      ...newOrder(randomDni()),
      customer: {
        documentType: "RUC",
        documentNumber: ruc,
        name: "EMPRESA DE PRUEBA S.A.C.",
        whatsapp: "944555666",
        email: null,
      },
    });
    const customer = await prisma.customer.findUniqueOrThrow({
      where: {
        documentType_documentNumber: {
          documentType: "RUC",
          documentNumber: ruc,
        },
      },
    });
    expect(customer.name).toBe("EMPRESA DE PRUEBA S.A.C.");
  });

  it("registra la creación en el historial en la misma transacción", async () => {
    const order = await repo.createServiceOrder(newOrder(randomDni()));
    const events = await prisma.orderEvent.findMany({
      where: { orderId: order.id },
    });
    expect(events).toEqual([
      expect.objectContaining({
        type: "CREATED",
        actorId: ids.admin,
        toStatus: "INGRESADO",
      }),
    ]);
  });

  it("con priorityFirst, los reingresos con prioridad van primero (HU-12)", async () => {
    const older = await repo.createServiceOrder(newOrder(randomDni()));
    const newer = await repo.createServiceOrder(newOrder(randomDni()));
    await prisma.serviceOrder.update({
      where: { id: older.id },
      data: { isPriority: true },
    });
    const scope = { branchId: ids.branch };
    const page = { skip: 0, take: 50 };
    const byDate = await repo.listOrders(scope, {}, page);
    expect(byDate.findIndex((o) => o.id === newer.id)).toBeLessThan(
      byDate.findIndex((o) => o.id === older.id),
    );
    const prioritized = await repo.listOrders(scope, {}, page, {
      priorityFirst: true,
    });
    expect(prioritized[0]?.id).toBe(older.id);
  });

  it("guarda la nota en el historial y el detalle trae estados anterior y nuevo (HU-13)", async () => {
    const order = await repo.createServiceOrder(newOrder(randomDni()));
    await repo.addOrderNote({
      orderId: order.id,
      actorId: ids.technician,
      note: "Se cambió la pasta térmica.",
    });
    const detail = await repo.findOrderDetail(order.id);
    const note = detail?.events.find((event) => event.type === "NOTE_ADDED");
    expect(note).toMatchObject({
      detail: "Se cambió la pasta térmica.",
      actor: { name: "Técnico Prueba" },
    });
    const created = detail?.events.find((event) => event.type === "CREATED");
    expect(created).toMatchObject({ fromStatus: null, toStatus: "INGRESADO" });
  });

  it("asigna el técnico solo si la orden no cambió mientras tanto (HU-10)", async () => {
    const order = await repo.createServiceOrder(newOrder(randomDni()));
    const assignment = {
      orderId: order.id,
      actorId: ids.admin,
      expected: { status: "INGRESADO" as const, technicianId: null },
      technicianId: ids.technician,
      toStatus: "EN_DIAGNOSTICO" as const,
      detail: "Técnico asignado: Técnico Prueba.",
      statusDetail: "Cambio automático al asignar el técnico.",
    };
    await expect(repo.assignTechnician(assignment)).resolves.toBe(true);
    // Segunda vez con los datos ya viejos: no se aplica.
    await expect(repo.assignTechnician(assignment)).resolves.toBe(false);

    const saved = await prisma.serviceOrder.findUniqueOrThrow({
      where: { id: order.id },
      select: { status: true, technicianId: true },
    });
    expect(saved).toEqual({
      status: "EN_DIAGNOSTICO",
      technicianId: ids.technician,
    });
    const types = await prisma.orderEvent.findMany({
      where: { orderId: order.id },
      orderBy: { createdAt: "asc" },
      select: { type: true },
    });
    expect(types.map((event) => event.type).sort()).toEqual([
      "CREATED",
      "STATUS_CHANGED",
      "TECHNICIAN_ASSIGNED",
    ]);
  });
  it("cambia el estado y escribe el historial solo si la orden no cambió (HU-14)", async () => {
    const order = await repo.createServiceOrder({
      ...newOrder(randomDni()),
      type: "WARRANTY",
      status: "EVALUACION_GARANTIA",
    });
    await prisma.serviceOrder.update({
      where: { id: order.id },
      data: { technicianId: ids.technician },
    });
    const change = {
      orderId: order.id,
      actorId: ids.technician,
      expected: {
        status: "EVALUACION_GARANTIA" as const,
        technicianId: ids.technician,
      },
      toStatus: "DERIVADO_A_SERVICIO" as const,
      detail: "Mal uso: golpe en la bisagra.",
      warrantyCause: {
        cause: "MISUSE" as const,
        reason: "Golpe en la bisagra.",
      },
    };
    await expect(repo.changeOrderStatus(change)).resolves.toBe(true);
    // Segunda vez con el estado ya viejo: no se aplica ni deja historial.
    await expect(repo.changeOrderStatus(change)).resolves.toBe(false);

    const saved = await prisma.serviceOrder.findUniqueOrThrow({
      where: { id: order.id },
      select: { status: true, warrantyCause: true, warrantyCauseReason: true },
    });
    expect(saved).toEqual({
      status: "DERIVADO_A_SERVICIO",
      warrantyCause: "MISUSE",
      warrantyCauseReason: "Golpe en la bisagra.",
    });
    const changes = await prisma.orderEvent.findMany({
      where: { orderId: order.id, type: "STATUS_CHANGED" },
    });
    expect(changes).toEqual([
      expect.objectContaining({
        actorId: ids.technician,
        fromStatus: "EVALUACION_GARANTIA",
        toStatus: "DERIVADO_A_SERVICIO",
        detail: "Mal uso: golpe en la bisagra.",
      }),
    ]);
  });

  it("el tablero trae solo las órdenes activas del técnico, con prioridad primero (HU-14)", async () => {
    const first = await repo.createServiceOrder(newOrder(randomDni()));
    const priority = await repo.createServiceOrder(newOrder(randomDni()));
    const delivered = await repo.createServiceOrder(newOrder(randomDni()));
    await prisma.serviceOrder.updateMany({
      where: { id: { in: [first.id, priority.id, delivered.id] } },
      data: { technicianId: ids.technician, status: "EN_DIAGNOSTICO" },
    });
    await prisma.serviceOrder.update({
      where: { id: priority.id },
      data: { isPriority: true },
    });
    await prisma.serviceOrder.update({
      where: { id: delivered.id },
      data: { status: "ENTREGADO" },
    });

    const board = await repo.listBoardOrders(ids.technician, [
      "ENTREGADO",
      "CERRADO_NOTA_CREDITO",
    ]);
    const boardIds = board.map((o) => o.id);
    expect(boardIds).not.toContain(delivered.id);
    expect(boardIds.indexOf(priority.id)).toBeLessThan(
      boardIds.indexOf(first.id),
    );
  });
  it("registra la entrega, apaga la prioridad y escribe el historial (HU-15)", async () => {
    const order = await repo.createServiceOrder(newOrder(randomDni()));
    await prisma.serviceOrder.update({
      where: { id: order.id },
      data: { status: "LISTO_PARA_ENTREGA", isPriority: true },
    });
    const deliveredAt = new Date("2026-12-03T04:30:00Z");
    const delivery = {
      orderId: order.id,
      actorId: ids.admin,
      expectedStatus: "LISTO_PARA_ENTREGA" as const,
      toStatus: "ENTREGADO" as const,
      deliveredAt,
      payment: {
        amount: "330.00",
        method: "CASH" as const,
        branchId: ids.branch,
      },
      deliveryDetail: "Equipo entregado al cliente.",
      paymentDetail: "Cobro de S/ 330.00 en efectivo.",
    };
    await expect(repo.deliverOrder(delivery)).resolves.toBe(true);
    // Segunda vez: la orden ya no está lista para entrega.
    await expect(repo.deliverOrder(delivery)).resolves.toBe(false);

    const saved = await prisma.serviceOrder.findUniqueOrThrow({
      where: { id: order.id },
      select: {
        status: true,
        deliveredAt: true,
        isPriority: true,
        paidAmount: true,
        paymentMethod: true,
        paidAt: true,
        paidBranchId: true,
        paymentTakenById: true,
      },
    });
    expect(saved).toMatchObject({
      status: "ENTREGADO",
      deliveredAt,
      isPriority: false,
      // HU-33: el cobro queda con monto, método, fecha, sucursal y quién cobró.
      paymentMethod: "CASH",
      paidAt: deliveredAt,
      paidBranchId: ids.branch,
      paymentTakenById: ids.admin,
    });
    expect(saved.paidAmount?.toFixed(2)).toBe("330.00");
    await expect(
      prisma.orderEvent.findMany({
        where: { orderId: order.id, type: "PAYMENT_RECORDED" },
        select: { actorId: true, detail: true },
      }),
    ).resolves.toEqual([
      { actorId: ids.admin, detail: "Cobro de S/ 330.00 en efectivo." },
    ]);
    const events = await prisma.orderEvent.findMany({
      where: { orderId: order.id, type: "DELIVERED" },
    });
    expect(events).toEqual([
      expect.objectContaining({
        actorId: ids.admin,
        fromStatus: "LISTO_PARA_ENTREGA",
        toStatus: "ENTREGADO",
      }),
    ]);
  });
  it("corrige los datos solo si siguen como se leyeron y la orden está activa", async () => {
    const order = await repo.createServiceOrder(newOrder(randomDni()));
    const expected = {
      equipmentTypeId: ids.equipmentType,
      brand: null,
      model: null,
      serialNumber: null,
      reportedFault: "Prueba de integración",
    };
    const update = {
      orderId: order.id,
      actorId: ids.admin,
      finalStatuses: ["ENTREGADO", "CERRADO_NOTA_CREDITO"] as const,
      expected,
      changes: { ...expected, brand: "HP" },
      detail: "Motivo: prueba\nMarca: (vacío) → «HP»",
    };
    await expect(repo.updateOrderDetails(update)).resolves.toBe(true);
    // Con los valores ya viejos: no se aplica ni deja historial.
    await expect(repo.updateOrderDetails(update)).resolves.toBe(false);

    const saved = await prisma.serviceOrder.findUniqueOrThrow({
      where: { id: order.id },
      select: { brand: true },
    });
    expect(saved.brand).toBe("HP");
    const events = await prisma.orderEvent.findMany({
      where: { orderId: order.id, type: "DETAILS_UPDATED" },
    });
    expect(events).toHaveLength(1);

    // Una orden entregada no se corrige.
    await prisma.serviceOrder.update({
      where: { id: order.id },
      data: { status: "ENTREGADO" },
    });
    await expect(
      repo.updateOrderDetails({
        ...update,
        expected: { ...expected, brand: "HP" },
        changes: { ...expected, brand: "Lenovo" },
      }),
    ).resolves.toBe(false);
  });
  it("registra una garantía con sus datos de compra y el paso automático en el historial (HU-16)", async () => {
    const receivedAt = new Date("2026-12-02T15:00:00Z");
    const order = await repo.createServiceOrder({
      ...newOrder(randomDni()),
      type: "WARRANTY",
      status: "INGRESADO_GARANTIA",
      receivedAt,
      warranty: {
        purchaseReceipt: "B001-123",
        purchaseDate: new Date("2026-01-10T00:00:00Z"),
        warrantyMonths: 12,
        warrantyException: false,
      },
      statusChange: {
        toStatus: "EVALUACION_GARANTIA",
        detail: "Garantía vigente hasta el 10/01/2027.",
      },
    });
    const saved = await prisma.serviceOrder.findUniqueOrThrow({
      where: { id: order.id },
      select: {
        status: true,
        receivedAt: true,
        purchaseReceipt: true,
        purchaseDate: true,
        warrantyMonths: true,
      },
    });
    expect(saved).toEqual({
      status: "EVALUACION_GARANTIA",
      receivedAt,
      purchaseReceipt: "B001-123",
      purchaseDate: new Date("2026-01-10T00:00:00Z"),
      warrantyMonths: 12,
    });
    // Historial en orden: primero el registro, luego el paso automático.
    const detail = await repo.findOrderDetail(order.id);
    expect(detail?.events.map((event) => event.type)).toEqual([
      "STATUS_CHANGED",
      "CREATED",
    ]);
    expect(detail?.events[0]).toMatchObject({
      fromStatus: "INGRESADO_GARANTIA",
      toStatus: "EVALUACION_GARANTIA",
    });
  });

  it("completa los datos de compra de una garantía solo en INGRESADO_GARANTIA (HU-16)", async () => {
    const order = await repo.createServiceOrder({
      ...newOrder(randomDni()),
      type: "WARRANTY",
      status: "INGRESADO_GARANTIA",
    });
    const registration = {
      orderId: order.id,
      actorId: ids.admin,
      warranty: {
        purchaseReceipt: "F001-77",
        purchaseDate: new Date("2025-01-10T00:00:00Z"),
        warrantyMonths: 6,
        warrantyException: false,
      },
      fromStatus: "INGRESADO_GARANTIA" as const,
      toStatus: "EN_DIAGNOSTICO" as const,
      detail: "Garantía vencida el 10/07/2025: pasa a servicio técnico.",
    };
    await expect(repo.registerWarrantyPurchase(registration)).resolves.toBe(
      true,
    );
    await expect(repo.registerWarrantyPurchase(registration)).resolves.toBe(
      false,
    );
    const saved = await prisma.serviceOrder.findUniqueOrThrow({
      where: { id: order.id },
      select: { status: true, purchaseReceipt: true },
    });
    expect(saved).toEqual({
      status: "EN_DIAGNOSTICO",
      purchaseReceipt: "F001-77",
    });
  });
  it("deshace el último cambio, limpia el técnico y lo registra (solo si no cambió)", async () => {
    const order = await repo.createServiceOrder(newOrder(randomDni()));
    await repo.assignTechnician({
      orderId: order.id,
      actorId: ids.admin,
      expected: { status: "INGRESADO", technicianId: null },
      technicianId: ids.technician,
      toStatus: "EN_DIAGNOSTICO",
      detail: "Técnico asignado: Técnico Prueba.",
      statusDetail: "Cambio automático al asignar el técnico.",
    });
    const events = await repo.listStatusEvents(order.id);
    expect(events.map((event) => event.type)).toEqual([
      "CREATED",
      "STATUS_CHANGED",
    ]);

    const revert = {
      orderId: order.id,
      actorId: ids.admin,
      fromStatus: "EN_DIAGNOSTICO" as const,
      toStatus: "INGRESADO" as const,
      cleanup: { technicianId: null },
      clearSettlement: false,
      detail: "Motivo: prueba",
    };
    await expect(repo.revertOrderStatus(revert)).resolves.toBe(true);
    await expect(repo.revertOrderStatus(revert)).resolves.toBe(false);

    const saved = await prisma.serviceOrder.findUniqueOrThrow({
      where: { id: order.id },
      select: { status: true, technicianId: true },
    });
    expect(saved).toEqual({ status: "INGRESADO", technicianId: null });
    const reverted = await prisma.orderEvent.findMany({
      where: { orderId: order.id, type: "STATUS_REVERTED" },
    });
    expect(reverted).toEqual([
      expect.objectContaining({
        fromStatus: "EN_DIAGNOSTICO",
        toStatus: "INGRESADO",
      }),
    ]);
  });

  it("registra y corrige el envío a la marca sin cambiar el estado (HU-18)", async () => {
    const order = await repo.createServiceOrder({
      ...newOrder(randomDni()),
      type: "WARRANTY",
      status: "ENVIADO_A_STA",
    });
    const sentAt = new Date("2026-12-03T00:00:00Z");
    const first = {
      orderId: order.id,
      actorId: ids.admin,
      expected: { staName: null, staSentAt: null },
      staName: "Servitec",
      staSentAt: sentAt,
      detail: "Enviado a Servitec, el 03/12/2026.",
    };
    await expect(repo.registerStaShipment(first)).resolves.toBe(true);
    // Repetirlo con los datos ya viejos no pisa el envío ni deja historial.
    await expect(repo.registerStaShipment(first)).resolves.toBe(false);

    await expect(
      repo.registerStaShipment({
        ...first,
        expected: { staName: "Servitec", staSentAt: sentAt },
        staName: "Servitec Lima",
        detail: "Envío corregido.",
      }),
    ).resolves.toBe(true);

    const saved = await repo.findOrderForShipment(order.id);
    expect(saved).toMatchObject({
      status: "ENVIADO_A_STA",
      staName: "Servitec Lima",
      staSentAt: sentAt,
    });
    const events = await prisma.orderEvent.findMany({
      where: { orderId: order.id, type: "STA_SENT" },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    expect(events.map((event) => event.detail)).toEqual([
      "Enviado a Servitec, el 03/12/2026.",
      "Envío corregido.",
    ]);

    // Fuera de ENVIADO_A_STA no se registra.
    await prisma.serviceOrder.update({
      where: { id: order.id },
      data: { status: "LISTO_ENTREGA_GARANTIA" },
    });
    await expect(
      repo.registerStaShipment({
        ...first,
        expected: { staName: "Servitec Lima", staSentAt: sentAt },
      }),
    ).resolves.toBe(false);
  });

  it("filtra Enviado a la marca por enviar o ya en la marca (HU-18)", async () => {
    const warranty = (status: "ENVIADO_A_STA" | "LISTO_ENTREGA_GARANTIA") =>
      repo.createServiceOrder({
        ...newOrder(randomDni()),
        type: "WARRANTY",
        status,
      });
    const pending = await warranty("ENVIADO_A_STA");
    const inBrand = await warranty("ENVIADO_A_STA");
    const returned = await warranty("LISTO_ENTREGA_GARANTIA");
    const sentAt = new Date("2026-12-03T00:00:00Z");
    await prisma.serviceOrder.updateMany({
      where: { id: { in: [inBrand.id, returned.id] } },
      data: { staName: "Servitec", staSentAt: sentAt },
    });

    const scope = { branchId: ids.branch };
    const page = { skip: 0, take: 50 };
    const shipmentIds = async (shipment: "por-enviar" | "en-la-marca") =>
      (await repo.listOrders(scope, { shipment }, page)).map((o) => o.id);
    await expect(shipmentIds("por-enviar")).resolves.toEqual([pending.id]);
    await expect(shipmentIds("en-la-marca")).resolves.toEqual([inBrand.id]);
    await expect(
      repo.countOrders(scope, { shipment: "en-la-marca", status: "INGRESADO" }),
    ).resolves.toBe(0);
  });

  it("panel del técnico: sus órdenes y las que terminó (HU-38)", async () => {
    const dashboard = await import("@/repositories/dashboard-repository");
    const finalStatuses = ["ENTREGADO", "CERRADO_NOTA_CREDITO"] as const;
    const technicianId = randomUUID();
    await prisma.user.create({
      data: {
        id: technicianId,
        name: "Técnico Panel",
        email: `${technicianId}@prueba.test`,
        role: "TECNICO",
        branchId: ids.branch,
      },
    });
    try {
      const mine = await repo.createServiceOrder(newOrder(randomDni()));
      const other = await repo.createServiceOrder(newOrder(randomDni()));
      await prisma.serviceOrder.update({
        where: { id: mine.id },
        data: { technicianId, status: "LISTO_PARA_ENTREGA" },
      });
      const before = new Date(Date.now() - 60_000);
      await prisma.orderEvent.createMany({
        data: [
          {
            orderId: mine.id,
            type: "STATUS_CHANGED",
            actorId: technicianId,
            fromStatus: "EN_REPARACION",
            toStatus: "LISTO_PARA_ENTREGA",
          },
          // Otro técnico u otro estado no cuentan como terminadas por él.
          {
            orderId: other.id,
            type: "STATUS_CHANGED",
            actorId: ids.technician,
            fromStatus: "EN_REPARACION",
            toStatus: "LISTO_PARA_ENTREGA",
          },
          {
            orderId: mine.id,
            type: "STATUS_CHANGED",
            actorId: technicianId,
            fromStatus: "EN_DIAGNOSTICO",
            toStatus: "EN_REPARACION",
          },
        ],
      });

      await expect(
        dashboard.findFinishedByTechnicianSince(technicianId, before),
      ).resolves.toHaveLength(1);
      const statuses = await dashboard.countActiveByStatus(
        { technicianId },
        finalStatuses,
      );
      expect(statuses).toEqual([
        { status: "LISTO_PARA_ENTREGA", _count: { _all: 1 } },
      ]);
      const active = await dashboard.findActiveWithLastStatusChange(
        { technicianId },
        finalStatuses,
      );
      expect(active.map((order) => order.id)).toEqual([mine.id]);
    } finally {
      await prisma.orderEvent.deleteMany({ where: { actorId: technicianId } });
      await prisma.serviceOrder.updateMany({
        where: { technicianId },
        data: { technicianId: null },
      });
      await prisma.user.delete({ where: { id: technicianId } });
    }
  });

  it("carga de los técnicos de una sucursal con sus prioridades (HU-37)", async () => {
    const dashboard = await import("@/repositories/dashboard-repository");
    const finalStatuses = ["ENTREGADO", "CERRADO_NOTA_CREDITO"] as const;
    // Técnico propio de esta prueba, para que otras órdenes no cuenten.
    const technicianId = randomUUID();
    await prisma.user.create({
      data: {
        id: technicianId,
        name: "Técnico Carga",
        email: `${technicianId}@prueba.test`,
        role: "TECNICO",
        branchId: ids.branch,
      },
    });
    try {
      const assign = async (data: {
        status?: "ENTREGADO" | "REINGRESO_GARANTIA_SERV";
        isPriority?: boolean;
      }) => {
        const order = await repo.createServiceOrder(newOrder(randomDni()));
        await prisma.serviceOrder.update({
          where: { id: order.id },
          data: { technicianId, ...data },
        });
      };
      await assign({});
      await assign({ status: "REINGRESO_GARANTIA_SERV", isPriority: true });
      // Entregada: ya no cuenta como activa.
      await assign({ status: "ENTREGADO" });

      const load = await dashboard.listTechnicianLoad(
        ids.branch,
        finalStatuses,
      );
      expect(load.find((row) => row.id === technicianId)).toEqual({
        id: technicianId,
        name: "Técnico Carga",
        activeOrders: 2,
        priorityOrders: 1,
      });
      // De otra sucursal no aparece.
      await expect(
        dashboard.listTechnicianLoad(randomUUID(), finalStatuses),
      ).resolves.toEqual([]);
    } finally {
      await prisma.serviceOrder.updateMany({
        where: { technicianId },
        data: { technicianId: null },
      });
      await prisma.user.delete({ where: { id: technicianId } });
    }
  });

  it("consultas del panel de inicio por sucursal (HU-36)", async () => {
    const dashboard = await import("@/repositories/dashboard-repository");
    const finalStatuses = ["ENTREGADO", "CERRADO_NOTA_CREDITO"] as const;
    const scope = { branchId: ids.branch };
    const active = await repo.createServiceOrder(newOrder(randomDni()));
    const delivered = await repo.createServiceOrder(newOrder(randomDni()));
    const paidAt = new Date();
    await prisma.serviceOrder.update({
      where: { id: delivered.id },
      data: {
        status: "ENTREGADO",
        deliveredAt: paidAt,
        paidAt,
        paidAmount: "45.50",
        paymentMethod: "CARD",
        paidBranchId: ids.branch,
        paymentTakenById: ids.admin,
      },
    });

    const byStatus = await dashboard.countActiveByStatus(scope, finalStatuses);
    expect(byStatus.map((row) => row.status)).not.toContain("ENTREGADO");

    const withLast = await dashboard.findActiveWithLastStatusChange(
      scope,
      finalStatuses,
    );
    const mine = withLast.find((order) => order.id === active.id);
    // El registro (CREATED) fija el primer estado.
    expect(mine?.events).toHaveLength(1);
    expect(withLast.some((order) => order.id === delivered.id)).toBe(false);

    const since = new Date(paidAt.getTime() - 60_000);
    const payments = await dashboard.findPaymentsSince(scope, since);
    expect(
      payments.map((payment) => [
        payment.paidAmount?.toFixed(2),
        payment.paymentMethod,
        payment.paidBranch?.id,
      ]),
    ).toContainEqual(["45.50", "CARD", ids.branch]);
    // Otra sucursal no ve estos cobros.
    await expect(
      dashboard.findPaymentsSince({ branchId: randomUUID() }, since),
    ).resolves.toEqual([]);
    await expect(
      dashboard.findDeliveredSince(scope, since),
    ).resolves.toContainEqual({ deliveredAt: paidAt });
  });

  it("filtra por la cotización de la tienda o de la marca", async () => {
    const create = async (
      status: "ESPERANDO_APROBACION" | "ESPERANDO_APROB_STA" | "EN_REPARACION",
      data: {
        quote?: "PENDING" | "APPROVED" | "REJECTED";
        staQuoteResponse?: "PENDING" | "APPROVED" | "REJECTED";
      } = {},
    ) => {
      const order = await repo.createServiceOrder({
        ...newOrder(randomDni()),
        status,
      });
      if (data.quote) {
        await prisma.quote.create({
          data: {
            orderId: order.id,
            createdById: ids.admin,
            response: data.quote,
          },
        });
      }
      if (data.staQuoteResponse) {
        await prisma.serviceOrder.update({
          where: { id: order.id },
          data: { staQuoteResponse: data.staQuoteResponse },
        });
      }
      return order.id;
    };
    const toRegister = await create("ESPERANDO_APROBACION");
    const waiting = await create("ESPERANDO_APROBACION", { quote: "PENDING" });
    const waitingBrand = await create("ESPERANDO_APROB_STA", {
      staQuoteResponse: "PENDING",
    });
    const approved = await create("EN_REPARACION", { quote: "APPROVED" });
    const rejectedBrand = await create("EN_REPARACION", {
      staQuoteResponse: "REJECTED",
    });
    const mine = [toRegister, waiting, waitingBrand, approved, rejectedBrand];

    const scope = { branchId: ids.branch };
    const page = { skip: 0, take: 200 };
    // Otras pruebas de esta suite también crean cotizaciones: solo cuentan las de aquí.
    const quoteIds = async (
      quote: "por-registrar" | "esperando-cliente" | "aprobadas" | "rechazadas",
    ) =>
      (await repo.listOrders(scope, { quote }, page))
        .map((order) => order.id)
        .filter((id) => mine.includes(id))
        .sort();
    await expect(quoteIds("por-registrar")).resolves.toEqual([toRegister]);
    await expect(quoteIds("esperando-cliente")).resolves.toEqual(
      [waiting, waitingBrand].sort(),
    );
    await expect(quoteIds("aprobadas")).resolves.toEqual([approved]);
    await expect(quoteIds("rechazadas")).resolves.toEqual([rejectedBrand]);
    // Se combina con los demás filtros (AND).
    await expect(
      repo.countOrders(scope, { quote: "aprobadas", status: "INGRESADO" }),
    ).resolves.toBe(0);
  });

  it("registra la respuesta de la marca, cambia el estado y queda en el historial (HU-19)", async () => {
    const order = await repo.createServiceOrder({
      ...newOrder(randomDni()),
      type: "WARRANTY",
      status: "ENVIADO_A_STA",
    });
    const sentAt = new Date("2026-12-03T00:00:00Z");
    await prisma.serviceOrder.update({
      where: { id: order.id },
      data: { staName: "Servitec", staSentAt: sentAt },
    });
    const data = {
      orderId: order.id,
      actorId: ids.admin,
      expectedSentAt: sentAt,
      resolution: "USER_FAULT" as const,
      returnedAt: new Date("2026-12-10T00:00:00Z"),
      toStatus: "LISTO_ENTREGA_GARANTIA" as const,
      detail: "Falla de usuario. Retorno el 10/12/2026.",
      management: {
        amount: "80.00",
        adjustedDetail: "Monto de gestión: de S/ 50.00 a S/ 80.00.",
      },
    };
    // Con un envío distinto al que vio el administrador no se aplica.
    await expect(
      repo.registerStaReturn({
        ...data,
        expectedSentAt: new Date("2026-12-04T00:00:00Z"),
      }),
    ).resolves.toBe(false);
    await expect(repo.registerStaReturn(data)).resolves.toBe(true);
    // Ya no está en ENVIADO_A_STA: la segunda vez no se aplica.
    await expect(repo.registerStaReturn(data)).resolves.toBe(false);

    const saved = await prisma.serviceOrder.findUniqueOrThrow({
      where: { id: order.id },
      select: {
        status: true,
        staResolution: true,
        staReturnedAt: true,
        managementFeeOverride: true,
      },
    });
    expect(saved).toMatchObject({
      status: "LISTO_ENTREGA_GARANTIA",
      staResolution: "USER_FAULT",
      staReturnedAt: new Date("2026-12-10T00:00:00Z"),
    });
    // La gestión del STA queda como la de la orden, con su ajuste.
    expect(saved.managementFeeOverride?.toFixed(2)).toBe("80.00");
    const adjusted = await prisma.orderEvent.findMany({
      where: { orderId: order.id, type: "TARIFF_ADJUSTED" },
    });
    expect(adjusted).toEqual([
      expect.objectContaining({
        actorId: ids.admin,
        detail: "Monto de gestión: de S/ 50.00 a S/ 80.00.",
      }),
    ]);
    const events = await repo.listStatusEvents(order.id);
    expect(events.at(-1)).toMatchObject({
      type: "STA_RESOLVED",
      toStatus: "LISTO_ENTREGA_GARANTIA",
    });
    const resolved = await prisma.orderEvent.findMany({
      where: { orderId: order.id, type: "STA_RESOLVED" },
    });
    expect(resolved).toEqual([
      expect.objectContaining({
        actorId: ids.admin,
        fromStatus: "ENVIADO_A_STA",
        toStatus: "LISTO_ENTREGA_GARANTIA",
        detail: "Falla de usuario. Retorno el 10/12/2026.",
      }),
    ]);
  });

  it("registra la liquidación al terminar, un solo descarte y la borra al deshacer (HU-31)", async () => {
    const settlement = await import("@/repositories/settlement-repository");
    const order = await repo.createServiceOrder(newOrder(randomDni()));
    await prisma.serviceOrder.update({
      where: { id: order.id },
      data: { status: "EN_REPARACION", technicianId: ids.technician },
    });
    const finish = {
      orderId: order.id,
      actorId: ids.technician,
      fromStatus: "EN_REPARACION" as const,
      toStatus: "LISTO_PARA_ENTREGA" as const,
      lines: [
        {
          type: "SERVICE" as const,
          description: "Limpieza interna",
          price: "40.00",
          quoteOptionId: null,
        },
        {
          type: "PART" as const,
          description: "Pasta térmica",
          price: "0.00",
          quoteOptionId: null,
        },
      ],
      statusDetail: "Trabajo terminado: limpieza.",
      settlementDetail: "Liquidación registrada.",
    };
    // Otro técnico no puede.
    await expect(
      settlement.finishWork({ ...finish, actorId: ids.admin }),
    ).resolves.toBe(false);
    await expect(settlement.finishWork(finish)).resolves.toBe(true);
    // Ya no está en reparación: la segunda vez no se aplica.
    await expect(settlement.finishWork(finish)).resolves.toBe(false);

    const stored = await settlement.findOrderForSettlement(order.id);
    expect(stored?.status).toBe("LISTO_PARA_ENTREGA");
    expect(
      stored?.settlementItems.map((item) => [
        item.type,
        item.description,
        item.price.toFixed(2),
        item.createdBy.name,
      ]),
    ).toEqual([
      ["SERVICE", "Limpieza interna", "40.00", "Técnico Prueba"],
      ["PART", "Pasta térmica", "0.00", "Técnico Prueba"],
    ]);
    const types = await prisma.orderEvent.findMany({
      where: { orderId: order.id },
      orderBy: { createdAt: "asc" },
      select: { type: true, actorId: true },
    });
    expect(types.slice(-2)).toEqual([
      { type: "STATUS_CHANGED", actorId: ids.technician },
      { type: "SETTLEMENT_RECORDED", actorId: ids.technician },
    ]);

    // Dos descartes a la vez: queda una sola línea de descarte.
    const discard = (description: string) =>
      settlement.saveDiscardWork({
        orderId: order.id,
        actorId: ids.admin,
        expectedStatus: "LISTO_PARA_ENTREGA",
        discard: { description, price: "50.00" },
        detail: description,
      });
    await expect(
      Promise.all([discard("Prueba A"), discard("Prueba B")]),
    ).resolves.toEqual([true, true]);
    await expect(
      prisma.settlementItem.count({
        where: { orderId: order.id, type: "DISCARD" },
      }),
    ).resolves.toBe(1);

    // Deshacer el paso a Listo para entrega borra toda la liquidación.
    await expect(
      repo.revertOrderStatus({
        orderId: order.id,
        actorId: ids.admin,
        fromStatus: "LISTO_PARA_ENTREGA",
        toStatus: "EN_REPARACION",
        cleanup: {},
        clearSettlement: true,
        detail: "Motivo: prueba",
      }),
    ).resolves.toBe(true);
    await expect(
      prisma.settlementItem.count({ where: { orderId: order.id } }),
    ).resolves.toBe(0);
  });

  it("registra un solo reingreso aunque lleguen dos a la vez, vinculado y con prioridad (HU-30)", async () => {
    const finalStatuses = ["ENTREGADO", "CERRADO_NOTA_CREDITO"] as const;
    const dni = randomDni();
    const original = await repo.createServiceOrder(newOrder(dni));
    await prisma.serviceOrder.update({
      where: { id: original.id },
      data: { status: "ENTREGADO", deliveredAt: new Date() },
    });
    await prisma.orderEvent.create({
      data: {
        orderId: original.id,
        type: "STATUS_CHANGED",
        actorId: ids.admin,
        fromStatus: "EN_REPARACION",
        toStatus: "LISTO_PARA_ENTREGA",
        detail: "Trabajo terminado.",
      },
    });

    const [candidate] = await repo.findReentryCandidates(
      { documentNumber: dni },
      finalStatuses,
      10,
    );
    expect(candidate).toMatchObject({
      id: original.id,
      events: [{ fromStatus: "EN_REPARACION" }],
      reentries: [],
    });

    const reentry = {
      ...newOrder(dni),
      status: "REINGRESO_GARANTIA_SERV" as const,
    };
    const link = {
      originalOrderId: original.id,
      note: `Reingreso por garantía de servicio de ${original.number}.`,
    };
    const outcomes = await Promise.all([
      repo.createReentryOrder(reentry, link, finalStatuses),
      repo.createReentryOrder(
        { ...reentry, trackingToken: randomUUID() },
        link,
        finalStatuses,
      ),
    ]);
    const created = outcomes.find((outcome) => outcome.ok);
    const blocked = outcomes.find((outcome) => !outcome.ok);
    if (!created?.ok) throw new Error("se esperaba un reingreso registrado");
    expect(blocked).toEqual({
      ok: false,
      reason: "in_progress",
      number: created.number,
    });

    const saved = await prisma.serviceOrder.findUniqueOrThrow({
      where: { id: created.id },
      select: {
        status: true,
        originalOrderId: true,
        isPriority: true,
        events: { select: { type: true, detail: true } },
      },
    });
    expect(saved).toEqual({
      status: "REINGRESO_GARANTIA_SERV",
      originalOrderId: original.id,
      isPriority: true,
      events: [
        {
          type: "CREATED",
          detail: `Orden ${created.number} registrada. ${link.note}`,
        },
      ],
    });
    const [withReentry] = await repo.findReentryCandidates(
      { number: original.number },
      finalStatuses,
      10,
    );
    expect(withReentry.reentries).toEqual([{ number: created.number }]);

    // Si la original ya no está entregada, no se registra.
    await prisma.serviceOrder.update({
      where: { id: original.id },
      data: { status: "LISTO_PARA_ENTREGA" },
    });
    await expect(
      repo.createReentryOrder(
        { ...reentry, trackingToken: randomUUID() },
        link,
        finalStatuses,
      ),
    ).resolves.toEqual({ ok: false, reason: "changed" });
  });

  it("registra la nota de crédito y cierra la orden una sola vez (HU-29)", async () => {
    const order = await repo.createServiceOrder({
      ...newOrder(randomDni()),
      type: "WARRANTY",
      status: "ENVIADO_A_STA",
    });
    const sentAt = new Date("2026-12-03T00:00:00Z");
    await prisma.serviceOrder.update({
      where: { id: order.id },
      data: { staName: "Servitec", staSentAt: sentAt },
    });
    const data = {
      orderId: order.id,
      actorId: ids.admin,
      expectedSentAt: sentAt,
      toStatus: "CERRADO_NOTA_CREDITO" as const,
      creditNote: { type: "CREDIT_BALANCE" as const, amount: "1200.50" },
      detail: "Nota de crédito: saldo a favor de S/ 1,200.50.",
    };
    // Dos registros a la vez: solo uno se aplica.
    const outcomes = await Promise.all([
      repo.registerStaCreditNote(data),
      repo.registerStaCreditNote({
        ...data,
        creditNote: { type: "PRODUCT_EXCHANGE", product: "Laptop equivalente" },
      }),
    ]);
    expect([...outcomes].sort()).toEqual([false, true]);

    const saved = await prisma.serviceOrder.findUniqueOrThrow({
      where: { id: order.id },
      select: {
        status: true,
        staResolution: true,
        creditNoteType: true,
        creditNoteProduct: true,
        creditNoteAmount: true,
        staReturnedAt: true,
      },
    });
    expect(saved.status).toBe("CERRADO_NOTA_CREDITO");
    expect(saved.staResolution).toBe("CREDIT_NOTE");
    expect(saved.staReturnedAt).toBeNull();
    // Se guarda solo lo del tipo elegido.
    if (saved.creditNoteType === "CREDIT_BALANCE") {
      expect(saved.creditNoteAmount?.toFixed(2)).toBe("1200.50");
      expect(saved.creditNoteProduct).toBeNull();
    } else {
      expect(saved.creditNoteProduct).toBe("Laptop equivalente");
      expect(saved.creditNoteAmount).toBeNull();
    }
    await expect(
      prisma.orderEvent.count({
        where: {
          orderId: order.id,
          type: "STA_RESOLVED",
          actorId: ids.admin,
          fromStatus: "ENVIADO_A_STA",
          toStatus: "CERRADO_NOTA_CREDITO",
        },
      }),
    ).resolves.toBe(1);
  });

  it("registra la cotización de la marca y el cliente responde una sola vez (HU-28)", async () => {
    const order = await repo.createServiceOrder({
      ...newOrder(randomDni()),
      type: "WARRANTY",
      status: "ENVIADO_A_STA",
    });
    const sentAt = new Date("2026-12-03T00:00:00Z");
    await prisma.serviceOrder.update({
      where: { id: order.id },
      data: { staName: "Servitec", staSentAt: sentAt },
    });
    const quote = {
      orderId: order.id,
      actorId: ids.admin,
      expectedSentAt: sentAt,
      amount: "350.50",
      toStatus: "ESPERANDO_APROB_STA" as const,
      detail: "Cotización externa: reparación de la marca por S/ 350.50.",
      // Igual a la que ya tenía la orden: sin ajuste en el historial.
      management: { amount: "50.00", adjustedDetail: null },
    };
    await expect(repo.registerStaExternalQuote(quote)).resolves.toBe(true);
    // Ya no está en ENVIADO_A_STA: la segunda vez no se aplica.
    await expect(repo.registerStaExternalQuote(quote)).resolves.toBe(false);

    const quoted = await prisma.serviceOrder.findUniqueOrThrow({
      where: { id: order.id },
      select: {
        status: true,
        staResolution: true,
        staQuoteAmount: true,
        staQuoteResponse: true,
        managementFeeOverride: true,
      },
    });
    expect(quoted.managementFeeOverride?.toFixed(2)).toBe("50.00");
    await expect(
      prisma.orderEvent.count({
        where: { orderId: order.id, type: "TARIFF_ADJUSTED" },
      }),
    ).resolves.toBe(0);
    expect(quoted).toMatchObject({
      status: "ESPERANDO_APROB_STA",
      staResolution: "EXTERNAL_QUOTE",
      staQuoteResponse: "PENDING",
    });
    expect(quoted.staQuoteAmount?.toFixed(2)).toBe("350.50");

    // Dos respuestas a la vez: solo una se guarda.
    const respond = (response: "APPROVED" | "REJECTED") =>
      repo.respondToStaQuote({
        orderId: order.id,
        toStatus: "LISTO_ENTREGA_GARANTIA",
        response,
        detail: `Respuesta ${response}`,
        statusDetail: "El cliente respondió.",
      });
    const outcomes = await Promise.all([
      respond("APPROVED"),
      respond("REJECTED"),
    ]);
    expect([...outcomes].sort()).toEqual(["answered", "ok"]);

    const answered = await prisma.serviceOrder.findUniqueOrThrow({
      where: { id: order.id },
      select: {
        status: true,
        staQuoteResponse: true,
        staQuoteRespondedAt: true,
      },
    });
    expect(answered.status).toBe("LISTO_ENTREGA_GARANTIA");
    expect(answered.staQuoteRespondedAt).toBeInstanceOf(Date);

    const events = await prisma.orderEvent.findMany({
      where: {
        orderId: order.id,
        type: {
          in: [
            "STA_RESOLVED",
            "QUOTE_APPROVED",
            "QUOTE_REJECTED",
            "STATUS_CHANGED",
          ],
        },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    const response =
      answered.staQuoteResponse === "APPROVED"
        ? "QUOTE_APPROVED"
        : "QUOTE_REJECTED";
    expect(events.map((event) => event.type).sort()).toEqual(
      ["STA_RESOLVED", response, "STATUS_CHANGED"].sort(),
    );
    // La respuesta es del cliente: sin usuario.
    expect(events.filter((event) => event.type !== "STA_RESOLVED")).toEqual([
      expect.objectContaining({ actorId: null }),
      expect.objectContaining({ actorId: null }),
    ]);
    const statusEvents = await repo.listStatusEvents(order.id);
    expect(statusEvents.at(-1)).toMatchObject({
      type: "STATUS_CHANGED",
      toStatus: "LISTO_ENTREGA_GARANTIA",
    });
  });

  it("transfiere la orden sin técnico y conserva número, estado y token (HU-24)", async () => {
    const order = await repo.createServiceOrder(newOrder(randomDni()));
    await repo.assignTechnician({
      orderId: order.id,
      actorId: ids.admin,
      expected: { status: "INGRESADO", technicianId: null },
      technicianId: ids.technician,
      toStatus: "EN_DIAGNOSTICO",
      detail: "Técnico asignado: Técnico Prueba.",
      statusDetail: "Cambio automático al asignar el técnico.",
    });
    const before = await prisma.serviceOrder.findUniqueOrThrow({
      where: { id: order.id },
      select: { number: true, trackingToken: true },
    });
    const suffix = randomUUID().slice(0, 8);
    const [destination, inactive] = await Promise.all([
      prisma.branch.create({
        data: {
          name: `Destino ${suffix}`,
          prefix: `${prefix.slice(0, 2)}${letters[(letters.indexOf(prefix[2] ?? "A") + 1) % 26]}`,
          address: "—",
          whatsapp: "900000001",
        },
      }),
      prisma.branch.create({
        data: {
          name: `Inactiva ${suffix}`,
          prefix: `${prefix.slice(0, 2)}${letters[(letters.indexOf(prefix[2] ?? "A") + 2) % 26]}`,
          address: "—",
          whatsapp: "900000002",
          isActive: false,
        },
      }),
    ]);

    try {
      const transfer = {
        orderId: order.id,
        actorId: ids.admin,
        expected: {
          branchId: ids.branch,
          status: "EN_DIAGNOSTICO" as const,
          technicianId: ids.technician,
        },
        toBranchId: destination.id,
        detail: "De origen a destino.\nMotivo: técnico especialista.",
      };
      await expect(
        repo.transferOrder({ ...transfer, toBranchId: inactive.id }),
      ).resolves.toBe("branch_inactive");
      await expect(
        repo.transferOrder({
          ...transfer,
          expected: { ...transfer.expected, technicianId: null },
        }),
      ).resolves.toBe("changed");
      await expect(repo.transferOrder(transfer)).resolves.toBe("ok");
      // Con los datos ya viejos no se vuelve a aplicar.
      await expect(repo.transferOrder(transfer)).resolves.toBe("changed");

      const saved = await prisma.serviceOrder.findUniqueOrThrow({
        where: { id: order.id },
        select: {
          number: true,
          trackingToken: true,
          status: true,
          branchId: true,
          technicianId: true,
        },
      });
      expect(saved).toEqual({
        ...before,
        status: "EN_DIAGNOSTICO",
        branchId: destination.id,
        technicianId: null,
      });
      const transfers = await prisma.orderEvent.findMany({
        where: { orderId: order.id, type: "TRANSFERRED" },
      });
      expect(transfers).toEqual([
        expect.objectContaining({
          actorId: ids.admin,
          fromBranchId: ids.branch,
          toBranchId: destination.id,
          detail: transfer.detail,
        }),
      ]);
    } finally {
      await prisma.orderEvent.deleteMany({ where: { orderId: order.id } });
      await prisma.serviceOrder.deleteMany({ where: { id: order.id } });
      await prisma.branch.deleteMany({
        where: { id: { in: [destination.id, inactive.id] } },
      });
    }
  });
});
