import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { OrderStatus } from "@/generated/prisma/enums";
import { formatPEN } from "@/lib/money";
import {
  type OrderCreateInput,
  PAYMENT_METHOD_REQUIRED,
  STA_MANAGEMENT_REQUIRED,
} from "@/lib/schemas/order";
import type { SessionUser } from "@/services/auth";
import { DEMO_READ_ONLY, FORBIDDEN } from "@/services/authorization";
import { SETTLEMENT_REVERT_EFFECT } from "@/services/status-revert";

const orderRepo = vi.hoisted(() => ({
  createServiceOrder: vi.fn(),
  countOrders: vi.fn(),
  listOrders: vi.fn(),
  findOrderDetail: vi.fn(),
  findOrderForUpdate: vi.fn(),
  assignTechnician: vi.fn(),
  addOrderNote: vi.fn(),
  listBoardOrders: vi.fn(),
  changeOrderStatus: vi.fn(),
  deliverOrder: vi.fn(),
  findOrderForEdit: vi.fn(),
  updateOrderDetails: vi.fn(),
  registerWarrantyPurchase: vi.fn(),
  findOrderForShipment: vi.fn(),
  registerStaShipment: vi.fn(),
  registerStaReturn: vi.fn(),
  registerStaExternalQuote: vi.fn(),
  registerStaCreditNote: vi.fn(),
  findReentryCandidates: vi.fn(),
  findReentrySource: vi.fn(),
  createReentryOrder: vi.fn(),
  listStatusEvents: vi.fn(),
  revertOrderStatus: vi.fn(),
  transferOrder: vi.fn(),
}));
const branchRepo = vi.hoisted(() => ({
  findBranchById: vi.fn(),
  listBranchOptions: vi.fn(),
}));
const customerRepo = vi.hoisted(() => ({ findCustomerByDocument: vi.fn() }));
const equipmentRepo = vi.hoisted(() => ({
  listActiveEquipmentTypes: vi.fn(),
  findEquipmentType: vi.fn(),
}));
const staffRepo = vi.hoisted(() => ({
  findStaffMember: vi.fn(),
  listActiveTechnicians: vi.fn(),
}));
const media = vi.hoisted(() => ({
  isMediaConfigured: vi.fn(),
  uploadImage: vi.fn(),
  deleteImage: vi.fn(),
  evidenceUrl: vi.fn(
    (publicId: string, variant: string) => `signed:${variant}:${publicId}`,
  ),
}));

vi.mock("@/repositories/order-repository", () => orderRepo);
vi.mock("@/repositories/branch-repository", () => branchRepo);
vi.mock("@/repositories/customer-repository", () => customerRepo);
vi.mock("@/repositories/equipment-type-repository", () => equipmentRepo);
vi.mock("@/repositories/staff-repository", () => staffRepo);
vi.mock("@/services/media", () => media);
const decolecta = vi.hoisted(() => ({ findOfficialName: vi.fn() }));
vi.mock("@/services/decolecta", () => decolecta);
const settings = vi.hoisted(() => ({
  getGlobalTariffs: vi.fn(async () => ({
    minDiagnosisFeeCents: 3000,
    managementFeeCents: 5000,
    serviceWarrantyDays: 60,
  })),
}));
vi.mock("@/services/settings", () => settings);

// Borradores de orden: el permiso sobre el borrador lo decide su servicio.
const drafts = vi.hoisted(() => ({ usableDraftId: vi.fn() }));
vi.mock("@/services/order-drafts", () => drafts);
const workSettlement = vi.hoisted(() => ({ getChargesForDelivery: vi.fn() }));
vi.mock("@/services/work-settlement", () => workSettlement);

const {
  assignTechnician,
  createOrder,
  getOrderDetail,
  getOrderFormOptions,
  listOrders,
  lookupCustomer,
  MEDIA_UNAVAILABLE,
  ORDER_CHANGED,
  addOrderNote,
  NOTE_ON_FINISHED_ORDER,
  changeOrderStatus,
  getTechnicianBoard,
  INVALID_TRANSITION,
  STATUS_CHANGE_ON_FINISHED_ORDER,
  deliverOrder,
  NOT_READY_FOR_DELIVERY,
  editOrderDetails,
  getOrderEditOptions,
  EDIT_ON_FINISHED_ORDER,
  NOTHING_TO_UPDATE,
  registerWarrantyPurchase,
  PURCHASE_AFTER_INTAKE,
  WARRANTY_ALREADY_REGISTERED,
  revertOrderStatus,
  NOTHING_TO_REVERT,
  ONLY_GENERAL_ADMIN_REVERTS,
  REVERT_ON_FINISHED_ORDER,
  registerStaShipment,
  SHIPMENT_BEFORE_INTAKE,
  SHIPMENT_NOT_AT_STA,
  registerStaReturn,
  registerStaExternalQuote,
  registerStaCreditNote,
  searchReentryCandidates,
  createReentryOrder,
  REENTRY_NOT_DELIVERED,
  CHARGES_CHANGED,
  SETTLEMENT_MISSING,
  REENTRY_NOT_FOUND,
  REENTRY_NOT_REPAIRED,
  RETURN_BEFORE_SHIPMENT,
  RETURN_NOT_AT_STA,
  transferOrder,
  listTransferDestinations,
  TRANSFER_BRANCH_INACTIVE,
  TRANSFER_ON_FINISHED_ORDER,
  TRANSFER_SAME_BRANCH,
} = await import("@/services/orders");

const general: SessionUser = {
  id: "admin",
  name: "Dueño",
  email: "duenio@cym.pe",
  role: "ADMIN_GENERAL",
  branchId: null,
  branchName: null,
  avatarUrl: null,
};
const demo: SessionUser = { ...general, id: "demo", role: "DEMO" };
const branchAdmin: SessionUser = {
  ...general,
  id: "recepcion",
  role: "ADMIN_SUCURSAL",
  branchId: "b1",
  branchName: "Trujillo Centro",
};
const technician: SessionUser = {
  ...general,
  id: "t1",
  role: "TECNICO",
  branchId: "b1",
  branchName: "Trujillo Centro",
};

const input: OrderCreateInput = {
  type: "SERVICE",
  branchId: "b2",
  documentType: "DNI",
  documentNumber: "12345678",
  name: "Rosa Quispe",
  whatsapp: "987654321",
  email: null,
  equipmentTypeId: "laptop",
  brand: null,
  model: null,
  serialNumber: null,
  reportedFault: "No enciende",
  accessories: ["CHARGER"],
  accessoriesOther: null,
  physicalConditions: ["SCRATCHES"],
  physicalNotes: null,
  warranty: null,
};

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);

beforeEach(() => {
  vi.clearAllMocks();
  branchRepo.findBranchById.mockResolvedValue({ id: "b1", isActive: true });
  equipmentRepo.findEquipmentType.mockResolvedValue({
    id: "laptop",
    isActive: true,
  });
  orderRepo.createServiceOrder.mockResolvedValue({
    id: "o1",
    number: "TRU-000001",
  });
  media.isMediaConfigured.mockReturnValue(true);
  media.uploadImage.mockImplementation(
    async () => `cym/evidence/${media.uploadImage.mock.calls.length}`,
  );
});

describe("createOrder desde un borrador", () => {
  it("pasa el borrador a la transacción para eliminarlo junto con la orden", async () => {
    drafts.usableDraftId.mockResolvedValue("d1");
    await createOrder(branchAdmin, input, [], "d1");
    expect(drafts.usableDraftId).toHaveBeenCalledWith(
      branchAdmin,
      "d1",
      "NEW_ORDER",
    );
    expect(orderRepo.createServiceOrder).toHaveBeenCalledWith(
      expect.objectContaining({ draftId: "d1" }),
    );
  });

  it("si el borrador no se puede usar, la orden se registra igual y no lo toca", async () => {
    drafts.usableDraftId.mockResolvedValue(null);
    await createOrder(branchAdmin, input, [], "ajeno");
    expect(orderRepo.createServiceOrder).toHaveBeenCalledWith(
      expect.objectContaining({ draftId: null }),
    );
  });
});

describe("createOrder (HU-04 a HU-07)", () => {
  it("el administrador de sucursal registra en su sucursal, aunque el navegador envíe otra", async () => {
    await expect(createOrder(branchAdmin, input, [])).resolves.toEqual({
      ok: true,
      data: { id: "o1", number: "TRU-000001" },
    });
    expect(branchRepo.findBranchById).toHaveBeenCalledWith("b1");
    expect(orderRepo.createServiceOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        branchId: "b1",
        createdById: "recepcion",
        type: "SERVICE",
        customer: {
          documentType: "DNI",
          documentNumber: "12345678",
          name: "Rosa Quispe",
          whatsapp: "987654321",
          email: null,
        },
        status: "INGRESADO",
        photoPublicIds: [],
      }),
    );
  });

  it("servicio técnico no guarda datos de compra ni cambia de estado", async () => {
    await createOrder(branchAdmin, input, []);
    expect(orderRepo.createServiceOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "INGRESADO",
        warranty: null,
        statusChange: null,
        receivedAt: expect.any(Date),
      }),
    );
  });

  it("genera un token largo, distinto del número de orden (HU-04, criterio 5)", async () => {
    await createOrder(branchAdmin, input, []);
    const [data] = orderRepo.createServiceOrder.mock.calls[0];
    expect(data.trackingToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("el administrador general elige la sucursal, que debe estar activa", async () => {
    await createOrder(general, input, []);
    expect(branchRepo.findBranchById).toHaveBeenCalledWith("b2");

    await expect(
      createOrder(general, { ...input, branchId: undefined }, []),
    ).resolves.toMatchObject({
      ok: false,
      fieldErrors: { branchId: "Elige la sucursal." },
    });

    branchRepo.findBranchById.mockResolvedValue({ id: "b2", isActive: false });
    await expect(createOrder(general, input, [])).resolves.toMatchObject({
      ok: false,
      fieldErrors: { branchId: "Elige una sucursal activa." },
    });
  });

  it("el tipo de equipo debe ser de la lista activa (HU-06, criterio 1)", async () => {
    equipmentRepo.findEquipmentType.mockResolvedValue(null);
    await expect(createOrder(branchAdmin, input, [])).resolves.toMatchObject({
      ok: false,
      fieldErrors: { equipmentTypeId: expect.any(String) },
    });
    expect(orderRepo.createServiceOrder).not.toHaveBeenCalled();
  });

  it("la cuenta demo y el técnico no registran órdenes", async () => {
    await expect(createOrder(demo, input, [])).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    await expect(createOrder(technician, input, [])).resolves.toEqual({
      ok: false,
      error: FORBIDDEN,
    });
    expect(orderRepo.createServiceOrder).not.toHaveBeenCalled();
  });

  it("sube las fotos y guarda solo su public_id", async () => {
    await createOrder(branchAdmin, input, [JPEG, JPEG]);
    expect(media.uploadImage).toHaveBeenCalledTimes(2);
    expect(media.uploadImage).toHaveBeenCalledWith(JPEG, "cym/evidence");
    expect(orderRepo.createServiceOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        photoPublicIds: ["cym/evidence/1", "cym/evidence/2"],
      }),
    );
  });

  it("rechaza más de 5 fotos o archivos que no son imágenes, sin subir nada", async () => {
    await expect(
      createOrder(branchAdmin, input, Array(6).fill(JPEG)),
    ).resolves.toMatchObject({
      ok: false,
      fieldErrors: { photos: expect.any(String) },
    });
    await expect(
      createOrder(branchAdmin, input, [new Uint8Array([1, 2, 3])]),
    ).resolves.toMatchObject({ ok: false });
    expect(media.uploadImage).not.toHaveBeenCalled();
  });

  it("si Cloudinary no está configurado, pide quitar las fotos", async () => {
    media.isMediaConfigured.mockReturnValue(false);
    await expect(createOrder(branchAdmin, input, [JPEG])).resolves.toEqual({
      ok: false,
      error: MEDIA_UNAVAILABLE,
      fieldErrors: { photos: MEDIA_UNAVAILABLE },
    });
    // Sin fotos, la orden sí se guarda.
    await expect(createOrder(branchAdmin, input, [])).resolves.toMatchObject({
      ok: true,
    });
  });

  it("si la orden no se guarda, borra las fotos ya subidas", async () => {
    orderRepo.createServiceOrder.mockRejectedValue(new Error("db caída"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(createOrder(branchAdmin, input, [JPEG, JPEG])).rejects.toThrow(
      "db caída",
    );
    expect(media.deleteImage).toHaveBeenCalledWith("cym/evidence/1");
    expect(media.deleteImage).toHaveBeenCalledWith("cym/evidence/2");
  });
});

describe("lookupCustomer (HU-05, criterio 5)", () => {
  beforeEach(() => {
    customerRepo.findCustomerByDocument.mockResolvedValue(null);
    decolecta.findOfficialName.mockResolvedValue(null);
  });

  it("primero busca el cliente registrado en cualquier sucursal", async () => {
    customerRepo.findCustomerByDocument.mockResolvedValue({
      name: "Rosa Quispe",
      whatsapp: "987654321",
      email: null,
    });
    await expect(
      lookupCustomer(branchAdmin, "DNI", "12345678"),
    ).resolves.toEqual({
      ok: true,
      data: {
        source: "customer",
        name: "Rosa Quispe",
        whatsapp: "987654321",
        email: null,
      },
    });
    expect(customerRepo.findCustomerByDocument).toHaveBeenCalledWith(
      "DNI",
      "12345678",
    );
    expect(decolecta.findOfficialName).not.toHaveBeenCalled();
  });

  it("si es nuevo, trae el nombre (RENIEC) o la razón social (SUNAT)", async () => {
    decolecta.findOfficialName.mockResolvedValue("REXTIE S.A.C.");
    await expect(
      lookupCustomer(general, "RUC", "20601030013"),
    ).resolves.toEqual({
      ok: true,
      data: { source: "official", name: "REXTIE S.A.C." },
    });
    expect(decolecta.findOfficialName).toHaveBeenCalledWith(
      "RUC",
      "20601030013",
    );
  });

  it("si no se encuentra, se escribe a mano", async () => {
    await expect(
      lookupCustomer(branchAdmin, "DNI", "46027897"),
    ).resolves.toEqual({ ok: true, data: null });
  });

  it("la demo nunca consulta personas ni empresas reales", async () => {
    await expect(lookupCustomer(demo, "DNI", "46027897")).resolves.toEqual({
      ok: true,
      data: null,
    });
    expect(decolecta.findOfficialName).not.toHaveBeenCalled();
  });

  it("el técnico no consulta datos de clientes", async () => {
    await expect(
      lookupCustomer(technician, "DNI", "12345678"),
    ).resolves.toEqual({ ok: false, error: FORBIDDEN });
    expect(customerRepo.findCustomerByDocument).not.toHaveBeenCalled();
    expect(decolecta.findOfficialName).not.toHaveBeenCalled();
  });
});

describe("getOrderFormOptions", () => {
  it("el administrador de sucursal no elige sucursal; el general, entre las activas", async () => {
    equipmentRepo.listActiveEquipmentTypes.mockResolvedValue([
      { id: "laptop", name: "Laptop" },
    ]);
    branchRepo.listBranchOptions.mockResolvedValue([
      { id: "b1", name: "Centro", isActive: true },
      { id: "b2", name: "Norte", isActive: false },
    ]);
    await expect(getOrderFormOptions(branchAdmin)).resolves.toMatchObject({
      branches: null,
      fixedBranchName: "Trujillo Centro",
    });
    await expect(getOrderFormOptions(general)).resolves.toMatchObject({
      branches: [{ id: "b1", name: "Centro" }],
    });
    await expect(getOrderFormOptions(technician)).resolves.toBeNull();
  });
});

describe("listOrders (HU-08)", () => {
  beforeEach(() => {
    orderRepo.countOrders.mockResolvedValue(0);
    orderRepo.listOrders.mockResolvedValue([]);
  });

  it("el administrador de sucursal solo ve su sucursal, aunque filtre por otra", async () => {
    await listOrders(branchAdmin, { branchId: "b2", status: "INGRESADO" }, 1);
    expect(orderRepo.listOrders).toHaveBeenCalledWith(
      { branchId: "b1" },
      { branchId: undefined, status: "INGRESADO" },
      { skip: 0, take: 10 },
      { priorityFirst: false },
    );
  });

  it("el administrador general (y demo) ven todas y pueden filtrar por sucursal", async () => {
    await listOrders(general, { branchId: "b2" }, 1);
    expect(orderRepo.listOrders).toHaveBeenCalledWith(
      {},
      { branchId: "b2" },
      expect.anything(),
      { priorityFirst: false },
    );
    await listOrders(demo, {}, 1);
    expect(orderRepo.countOrders).toHaveBeenLastCalledWith({}, {});
  });

  it("el técnico solo ve las órdenes asignadas a él, con prioridad primero (HU-12)", async () => {
    await listOrders(technician, {}, 1);
    expect(orderRepo.countOrders).toHaveBeenCalledWith(
      { technicianId: "t1" },
      {},
    );
    expect(orderRepo.listOrders).toHaveBeenCalledWith(
      { technicianId: "t1" },
      {},
      { skip: 0, take: 10 },
      { priorityFirst: true },
    );
  });

  it("muestra la falla y marca como prioridad solo los reingresos activos (HU-12)", async () => {
    const row = {
      id: "o1",
      number: "TRU-000001",
      receivedAt: new Date("2026-12-01T15:00:00Z"),
      type: "SERVICE",
      status: "REINGRESO_GARANTIA_SERV",
      isPriority: true,
      reportedFault: "Vuelve a apagarse",
      branch: { name: "Centro" },
      customer: { name: "Rosa Quispe" },
      equipmentType: { name: "Laptop" },
      technician: { name: "Luis Técnico" },
    };
    orderRepo.countOrders.mockResolvedValue(2);
    orderRepo.listOrders.mockResolvedValue([
      row,
      { ...row, id: "o2", status: "ENTREGADO" },
    ]);
    const result = await listOrders(technician, {}, 1);
    expect(result?.items.map((item) => item.isPriority)).toEqual([true, false]);
    expect(result?.items[0]?.reportedFault).toBe("Vuelve a apagarse");
  });

  it("en Enviado a la marca indica si está por enviar o ya en la marca (HU-18)", async () => {
    const row = {
      id: "o1",
      number: "TRU-000001",
      receivedAt: new Date("2026-12-01T15:00:00Z"),
      type: "WARRANTY",
      status: "ENVIADO_A_STA",
      isPriority: false,
      reportedFault: "No enciende",
      staSentAt: null,
      branch: { name: "Centro" },
      customer: { name: "Rosa Quispe" },
      equipmentType: { name: "Laptop" },
      technician: null,
    };
    orderRepo.countOrders.mockResolvedValue(3);
    orderRepo.listOrders.mockResolvedValue([
      row,
      { ...row, id: "o2", staSentAt: new Date("2026-12-03T00:00:00Z") },
      {
        ...row,
        id: "o3",
        status: "LISTO_ENTREGA_GARANTIA",
        staSentAt: new Date("2026-12-03T00:00:00Z"),
      },
    ]);
    const result = await listOrders(general, { shipment: "por-enviar" }, 1);
    expect(result?.items.map((item) => item.staShipment)).toEqual([
      "PENDING",
      "SENT",
      null,
    ]);
    expect(orderRepo.listOrders).toHaveBeenCalledWith(
      {},
      { shipment: "por-enviar" },
      expect.anything(),
      expect.anything(),
    );
  });
});

const storedOrder = {
  id: "o1",
  number: "TRU-000001",
  trackingToken: "token-largo",
  type: "SERVICE",
  status: "INGRESADO",
  receivedAt: new Date("2026-12-01T15:00:00Z"),
  branchId: "b1",
  technicianId: null,
  equipmentTypeId: "laptop",
  purchaseReceipt: null,
  purchaseDate: null,
  warrantyMonths: null,
  warrantyException: false,
  warrantyCause: null,
  warrantyCauseReason: null,
  staName: null,
  staSentAt: null,
  staResolution: null,
  staReturnedAt: null,
  managementFeeOverride: null,
  creditNoteType: null,
  creditNoteProduct: null,
  creditNoteAmount: null,
  isPriority: false,
  paidAmount: null,
  paymentMethod: null,
  paidAt: null,
  paidBranch: null,
  paymentTakenBy: null,
  originalOrder: null,
  reentries: [],
  brand: null,
  model: null,
  serialNumber: null,
  reportedFault: "No enciende",
  accessories: [],
  accessoriesOther: null,
  physicalConditions: [],
  physicalNotes: null,
  deliveredAt: null,
  branch: {
    name: "Trujillo Centro",
    address: "Jr. Pizarro 123",
    whatsapp: "944111222",
    openingSchedule: [],
  },
  customer: {
    name: "Rosa Quispe",
    documentType: "DNI",
    documentNumber: "12345678",
    whatsapp: "987654321",
    email: null,
  },
  equipmentType: { name: "Laptop" },
  technician: null,
  createdBy: { name: "Recepción" },
  photos: [{ id: "p1", publicId: "cym/evidence/1" }],
  events: [],
};

describe("getOrderDetail (HU-09)", () => {
  beforeEach(() => {
    orderRepo.findOrderDetail.mockResolvedValue(storedOrder);
  });

  it("el administrador de otra sucursal no tiene acceso", async () => {
    await expect(
      getOrderDetail({ ...branchAdmin, branchId: "b9" }, "o1"),
    ).resolves.toEqual({ status: "forbidden" });
  });

  it("la orden inexistente es not_found", async () => {
    orderRepo.findOrderDetail.mockResolvedValue(null);
    await expect(getOrderDetail(general, "x")).resolves.toEqual({
      status: "not_found",
    });
  });

  it("muestra todo al administrador, con URLs firmadas y el enlace de seguimiento", async () => {
    const result = await getOrderDetail(branchAdmin, "o1");
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.order.customer.documentNumber).toBe("12345678");
    expect(result.order.trackingPath).toBe("/seguimiento/token-largo");
    expect(result.order.photos).toEqual([
      {
        id: "p1",
        thumbUrl: "signed:thumb:cym/evidence/1",
        fullUrl: "signed:full:cym/evidence/1",
      },
    ]);
    expect(result.order.permissions).toEqual({
      showAssign: true,
      canAssign: true,
      // Las notas del trabajo las escribe el técnico asignado (HU-13).
      canAddNote: false,
      // Aún no está lista para entrega (HU-15).
      showDeliver: false,
      canDeliver: false,
      showEdit: true,
      canEdit: true,
      showWarrantyPurchase: false,
      canWarrantyPurchase: false,
      showRevert: false,
      canRevert: false,
      showStaShipment: false,
      canStaShipment: false,
      showStaReturn: false,
      canStaReturn: false,
      showStaQuoteNotice: false,
      canStaQuoteNotice: false,
      // HU-24: orden activa de su sucursal.
      showTransfer: true,
      canTransfer: true,
    });
  });

  it("el técnico ve su orden sin DNI, contacto ni enlace público", async () => {
    orderRepo.findOrderDetail.mockResolvedValue({
      ...storedOrder,
      technicianId: "t1",
    });
    const result = await getOrderDetail(technician, "o1");
    if (result.status !== "ok") throw new Error("se esperaba ok");
    expect(result.order.customer).toEqual({
      name: "Rosa Quispe",
      documentType: "DNI",
      documentNumber: null,
      whatsapp: null,
      email: null,
    });
    expect(result.order.trackingPath).toBeNull();
    expect(result.order.permissions.showAssign).toBe(false);
    expect(result.order.permissions.canAddNote).toBe(true);
  });

  it("el técnico asignado puede clasificar la causa desde el detalle solo en EVALUACION_GARANTIA (HU-17)", async () => {
    const evaluating = {
      ...storedOrder,
      type: "WARRANTY",
      status: "EVALUACION_GARANTIA",
      technicianId: "t1",
    };
    orderRepo.findOrderDetail.mockResolvedValue(evaluating);
    const result = await getOrderDetail(technician, "o1");
    if (result.status !== "ok") throw new Error("se esperaba ok");
    expect(result.order.classifyMoves).toEqual([
      expect.objectContaining({
        action: "CLASSIFY_MISUSE",
        to: "DERIVADO_A_SERVICIO",
        label: "Mal uso",
        detail: {
          label: "Motivo de la clasificación",
          error: "Escribe el motivo de la clasificación.",
        },
      }),
      expect.objectContaining({ action: "CLASSIFY_SOFTWARE" }),
      expect.objectContaining({
        action: "CLASSIFY_FACTORY_DEFECT",
        to: "ENVIADO_A_STA",
      }),
    ]);

    // El administrador no clasifica (el cuadro se lo asigna al técnico).
    const admin = await getOrderDetail(general, "o1");
    if (admin.status !== "ok") throw new Error("se esperaba ok");
    expect(admin.order.classifyMoves).toEqual([]);

    // Ya clasificada: no hay opciones, y se muestra la causa con su motivo.
    orderRepo.findOrderDetail.mockResolvedValue({
      ...evaluating,
      status: "DERIVADO_A_SERVICIO",
      warrantyCause: "SOFTWARE",
      warrantyCauseReason: "Drivers corruptos.",
    });
    const classified = await getOrderDetail(technician, "o1");
    if (classified.status !== "ok") throw new Error("se esperaba ok");
    expect(classified.order.classifyMoves).toEqual([]);
    expect(classified.order.warrantyCause).toEqual({
      label: "Problema de software/configuración",
      reason: "Drivers corruptos.",
    });
  });

  it("sin clasificación, la causa es null", async () => {
    const result = await getOrderDetail(general, "o1");
    if (result.status !== "ok") throw new Error("se esperaba ok");
    expect(result.order.warrantyCause).toBeNull();
  });

  it("el técnico no abre órdenes de otro técnico", async () => {
    await expect(getOrderDetail(technician, "o1")).resolves.toEqual({
      status: "forbidden",
    });
  });

  it("demo ve el botón de asignar deshabilitado; en órdenes finalizadas no aparece", async () => {
    const result = await getOrderDetail(demo, "o1");
    if (result.status !== "ok") throw new Error("se esperaba ok");
    expect(result.order.permissions).toEqual({
      showAssign: true,
      canAssign: false,
      canAddNote: false,
      showDeliver: false,
      canDeliver: false,
      showEdit: true,
      canEdit: false,
      showWarrantyPurchase: false,
      canWarrantyPurchase: false,
      showRevert: false,
      canRevert: false,
      showStaShipment: false,
      canStaShipment: false,
      showStaReturn: false,
      canStaReturn: false,
      showStaQuoteNotice: false,
      canStaQuoteNotice: false,
      showTransfer: true,
      canTransfer: false,
    });

    orderRepo.findOrderDetail.mockResolvedValue({
      ...storedOrder,
      status: "ENTREGADO",
    });
    const delivered = await getOrderDetail(general, "o1");
    if (delivered.status !== "ok") throw new Error("se esperaba ok");
    expect(delivered.order.permissions.showAssign).toBe(false);
    // HU-24, criterio 1: no se transfiere una orden entregada.
    expect(delivered.order.permissions.showTransfer).toBe(false);
  });
});

describe("assignTechnician (HU-10)", () => {
  const order = {
    id: "o1",
    number: "TRU-000001",
    status: "INGRESADO",
    branchId: "b1",
    technicianId: null,
    technician: null,
  };
  const luis = {
    id: "t1",
    name: "Luis Técnico",
    role: "TECNICO",
    isActive: true,
    branchId: "b1",
  };

  beforeEach(() => {
    orderRepo.findOrderForUpdate.mockResolvedValue(order);
    staffRepo.findStaffMember.mockResolvedValue(luis);
    orderRepo.assignTechnician.mockResolvedValue(true);
  });

  it("de INGRESADO pasa a EN_DIAGNOSTICO y lo registra en el historial", async () => {
    await expect(assignTechnician(branchAdmin, "o1", "t1")).resolves.toEqual({
      ok: true,
      data: { technicianName: "Luis Técnico", status: "EN_DIAGNOSTICO" },
    });
    expect(orderRepo.assignTechnician).toHaveBeenCalledWith({
      orderId: "o1",
      actorId: "recepcion",
      expected: { status: "INGRESADO", technicianId: null },
      technicianId: "t1",
      toStatus: "EN_DIAGNOSTICO",
      detail: "Técnico asignado: Luis Técnico.",
      statusDetail: "Cambio automático al asignar el técnico.",
    });
  });

  it("en otro estado sin técnico, asigna sin cambiar el estado (criterio 3)", async () => {
    orderRepo.findOrderForUpdate.mockResolvedValue({
      ...order,
      status: "INGRESADO_GARANTIA",
    });
    await expect(assignTechnician(general, "o1", "t1")).resolves.toMatchObject({
      ok: true,
      data: { status: "INGRESADO_GARANTIA" },
    });
  });

  it("cambia el técnico por otro de la misma sucursal (criterio 4)", async () => {
    orderRepo.findOrderForUpdate.mockResolvedValue({
      ...order,
      status: "EN_DIAGNOSTICO",
      technicianId: "t0",
      technician: { name: "Ana Técnica" },
    });
    await assignTechnician(branchAdmin, "o1", "t1");
    expect(orderRepo.assignTechnician).toHaveBeenCalledWith(
      expect.objectContaining({
        toStatus: "EN_DIAGNOSTICO",
        detail: "Técnico cambiado de Ana Técnica a Luis Técnico.",
      }),
    );
  });

  it("solo técnicos activos de la sucursal de la orden (criterio 1)", async () => {
    for (const member of [
      { ...luis, isActive: false },
      { ...luis, branchId: "b2" },
      { ...luis, role: "ADMIN_SUCURSAL" },
      null,
    ]) {
      staffRepo.findStaffMember.mockResolvedValue(member);
      await expect(
        assignTechnician(branchAdmin, "o1", "t1"),
      ).resolves.toMatchObject({
        ok: false,
        fieldErrors: { technicianId: expect.any(String) },
      });
    }
    expect(orderRepo.assignTechnician).not.toHaveBeenCalled();
  });

  it("no en órdenes ENTREGADO ni CERRADO_NOTA_CREDITO", async () => {
    for (const status of ["ENTREGADO", "CERRADO_NOTA_CREDITO"]) {
      orderRepo.findOrderForUpdate.mockResolvedValue({ ...order, status });
      await expect(
        assignTechnician(general, "o1", "t1"),
      ).resolves.toMatchObject({ ok: false });
    }
  });

  it("no reasigna al mismo técnico", async () => {
    orderRepo.findOrderForUpdate.mockResolvedValue({
      ...order,
      technicianId: "t1",
    });
    await expect(
      assignTechnician(branchAdmin, "o1", "t1"),
    ).resolves.toMatchObject({ ok: false });
  });

  it("permisos: demo, técnico y administrador de otra sucursal no asignan", async () => {
    await expect(assignTechnician(demo, "o1", "t1")).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    await expect(assignTechnician(technician, "o1", "t1")).resolves.toEqual({
      ok: false,
      error: FORBIDDEN,
    });
    await expect(
      assignTechnician({ ...branchAdmin, branchId: "b2" }, "o1", "t1"),
    ).resolves.toEqual({ ok: false, error: FORBIDDEN });
    expect(orderRepo.assignTechnician).not.toHaveBeenCalled();
  });

  it("si la orden cambió mientras tanto, no pisa el cambio", async () => {
    orderRepo.assignTechnician.mockResolvedValue(false);
    await expect(assignTechnician(branchAdmin, "o1", "t1")).resolves.toEqual({
      ok: false,
      error: ORDER_CHANGED,
    });
  });
});

describe("historial en el detalle (HU-13, criterios 3 y 5)", () => {
  it("incluye el estado anterior y el nuevo de cada cambio, para técnico y administrador", async () => {
    const events = [
      {
        id: "e2",
        type: "STATUS_CHANGED",
        detail: "Cambio automático al asignar el técnico.",
        fromStatus: "INGRESADO",
        toStatus: "EN_DIAGNOSTICO",
        createdAt: new Date("2026-12-01T16:00:00Z"),
        actor: { name: "Recepción" },
      },
      {
        id: "e1",
        type: "NOTE_ADDED",
        detail: "Se cambió la pasta térmica.",
        fromStatus: null,
        toStatus: null,
        createdAt: new Date("2026-12-01T17:00:00Z"),
        actor: { name: "Luis Técnico" },
      },
    ];
    orderRepo.findOrderDetail.mockResolvedValue({
      ...storedOrder,
      technicianId: "t1",
      events,
    });
    for (const user of [technician, branchAdmin]) {
      const result = await getOrderDetail(user, "o1");
      if (result.status !== "ok") throw new Error("se esperaba ok");
      expect(result.order.events).toEqual([
        {
          id: "e2",
          type: "STATUS_CHANGED",
          detail: "Cambio automático al asignar el técnico.",
          fromStatus: "INGRESADO",
          toStatus: "EN_DIAGNOSTICO",
          createdAt: new Date("2026-12-01T16:00:00Z"),
          actorName: "Recepción",
        },
        {
          id: "e1",
          type: "NOTE_ADDED",
          detail: "Se cambió la pasta térmica.",
          fromStatus: null,
          toStatus: null,
          createdAt: new Date("2026-12-01T17:00:00Z"),
          actorName: "Luis Técnico",
        },
      ]);
    }
  });
});

describe("addOrderNote (HU-13, criterios 1 y 4)", () => {
  const assigned = {
    id: "o1",
    number: "TRU-000001",
    status: "EN_DIAGNOSTICO",
    branchId: "b1",
    technicianId: "t1",
    technician: { name: "Luis Técnico" },
  };

  beforeEach(() => {
    orderRepo.findOrderForUpdate.mockResolvedValue(assigned);
    orderRepo.addOrderNote.mockResolvedValue(undefined);
  });

  it("el técnico asignado guarda la nota en el historial", async () => {
    await expect(
      addOrderNote(technician, "o1", "Se cambió la pasta térmica."),
    ).resolves.toEqual({ ok: true, data: null });
    expect(orderRepo.addOrderNote).toHaveBeenCalledWith({
      orderId: "o1",
      actorId: "t1",
      note: "Se cambió la pasta térmica.",
    });
  });

  it("un técnico que no está asignado no puede escribir notas", async () => {
    await expect(
      addOrderNote({ ...technician, id: "t9" }, "o1", "Nota"),
    ).resolves.toEqual({ ok: false, error: FORBIDDEN });
  });

  it("los administradores no escriben notas del trabajo y la demo es de solo lectura", async () => {
    await expect(addOrderNote(branchAdmin, "o1", "Nota")).resolves.toEqual({
      ok: false,
      error: FORBIDDEN,
    });
    await expect(addOrderNote(general, "o1", "Nota")).resolves.toEqual({
      ok: false,
      error: FORBIDDEN,
    });
    await expect(addOrderNote(demo, "o1", "Nota")).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    expect(orderRepo.addOrderNote).not.toHaveBeenCalled();
  });

  it("no se agregan notas a una orden entregada o cerrada", async () => {
    for (const status of ["ENTREGADO", "CERRADO_NOTA_CREDITO"]) {
      orderRepo.findOrderForUpdate.mockResolvedValue({ ...assigned, status });
      await expect(addOrderNote(technician, "o1", "Nota")).resolves.toEqual({
        ok: false,
        error: NOTE_ON_FINISHED_ORDER,
      });
    }
    expect(orderRepo.addOrderNote).not.toHaveBeenCalled();
  });

  it("orden inexistente", async () => {
    orderRepo.findOrderForUpdate.mockResolvedValue(null);
    await expect(addOrderNote(technician, "x", "Nota")).resolves.toMatchObject({
      ok: false,
    });
  });
});

describe("changeOrderStatus (HU-14 y clasificación de garantía de la HU-17)", () => {
  const assigned = {
    id: "o1",
    number: "TRU-000001",
    status: "EN_DIAGNOSTICO",
    branchId: "b1",
    technicianId: "t1",
    technician: { name: "Luis Técnico" },
  };
  const change = (
    action: string,
    detail: string | null = null,
    expectedStatus: OrderStatus = "EN_DIAGNOSTICO",
  ) => ({ action, expectedStatus, detail });

  beforeEach(() => {
    orderRepo.findOrderForUpdate.mockResolvedValue(assigned);
    orderRepo.changeOrderStatus.mockResolvedValue(true);
  });

  it("servicio directo pasa a EN_REPARACION y queda en el historial", async () => {
    await expect(
      changeOrderStatus(technician, "o1", change("DIRECT_SERVICE")),
    ).resolves.toEqual({ ok: true, data: { status: "EN_REPARACION" } });
    expect(orderRepo.changeOrderStatus).toHaveBeenCalledWith({
      orderId: "o1",
      actorId: "t1",
      expected: { status: "EN_DIAGNOSTICO", technicianId: "t1" },
      toStatus: "EN_REPARACION",
      detail: "Servicio directo.",
      warrantyCause: undefined,
    });
  });

  it("sin solución exige el diagnóstico y lo guarda como detalle (criterio 3)", async () => {
    await expect(
      changeOrderStatus(technician, "o1", change("NO_SOLUTION", "   ")),
    ).resolves.toEqual({
      ok: false,
      error: "Escribe el diagnóstico.",
      fieldErrors: { detail: "Escribe el diagnóstico." },
    });
    expect(orderRepo.changeOrderStatus).not.toHaveBeenCalled();

    await expect(
      changeOrderStatus(
        technician,
        "o1",
        change("NO_SOLUTION", "Placa madre en corto."),
      ),
    ).resolves.toEqual({ ok: true, data: { status: "LISTO_PARA_ENTREGA" } });
    expect(orderRepo.changeOrderStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        toStatus: "LISTO_PARA_ENTREGA",
        detail: "Sin solución: Placa madre en corto.",
      }),
    );
  });

  it("trabajo terminado tiene su propio flujo con la liquidación (HU-31): aquí se rechaza", async () => {
    orderRepo.findOrderForUpdate.mockResolvedValue({
      ...assigned,
      status: "EN_REPARACION",
    });
    await expect(
      changeOrderStatus(
        technician,
        "o1",
        change("FINISH_WORK", "Cambio de teclado.", "EN_REPARACION"),
      ),
    ).resolves.toEqual({ ok: false, error: INVALID_TRANSITION });
    expect(orderRepo.changeOrderStatus).not.toHaveBeenCalled();
  });

  it("rechaza cambios que no están en el cuadro (criterio 4)", async () => {
    // EN_DIAGNOSTICO no tiene "Trabajo terminado".
    await expect(
      changeOrderStatus(technician, "o1", change("FINISH_WORK", "Listo")),
    ).resolves.toEqual({ ok: false, error: INVALID_TRANSITION });
    await expect(
      changeOrderStatus(technician, "o1", change("BORRAR_ORDEN")),
    ).resolves.toEqual({ ok: false, error: INVALID_TRANSITION });
    // Aprobar la cotización le corresponde al cliente (vista pública), no al
    // técnico: tiene su propio flujo y aquí se rechaza.
    orderRepo.findOrderForUpdate.mockResolvedValue({
      ...assigned,
      status: "ESPERANDO_APROBACION",
    });
    await expect(
      changeOrderStatus(
        technician,
        "o1",
        change("APPROVE_QUOTE", null, "ESPERANDO_APROBACION"),
      ),
    ).resolves.toEqual({ ok: false, error: INVALID_TRANSITION });
    expect(orderRepo.changeOrderStatus).not.toHaveBeenCalled();
  });

  it.each([
    ["DELIVER", "LISTO_PARA_ENTREGA"],
    ["WARRANTY_VALID", "INGRESADO_GARANTIA"],
    ["STA_WARRANTY_APPROVED", "ENVIADO_A_STA"],
    ["STA_USER_FAULT", "ENVIADO_A_STA"],
    ["STA_CREDIT_NOTE", "ENVIADO_A_STA"],
  ] as const)(
    "el administrador no puede saltarse el flujo propio de %s",
    async (action, status) => {
      orderRepo.findOrderForUpdate.mockResolvedValue({ ...assigned, status });
      await expect(
        changeOrderStatus(general, "o1", change(action, null, status)),
      ).resolves.toEqual({ ok: false, error: INVALID_TRANSITION });
      expect(orderRepo.changeOrderStatus).not.toHaveBeenCalled();
    },
  );

  it("solo el técnico asignado; DEMO nunca", async () => {
    await expect(
      changeOrderStatus(
        { ...technician, id: "t9" },
        "o1",
        change("DIRECT_SERVICE"),
      ),
    ).resolves.toEqual({ ok: false, error: FORBIDDEN });
    await expect(
      changeOrderStatus(demo, "o1", change("DIRECT_SERVICE")),
    ).resolves.toEqual({ ok: false, error: DEMO_READ_ONLY });
    expect(orderRepo.changeOrderStatus).not.toHaveBeenCalled();
  });

  it("el administrador no hace las acciones del técnico, pero sí las compartidas del reingreso", async () => {
    await expect(
      changeOrderStatus(branchAdmin, "o1", change("DIRECT_SERVICE")),
    ).resolves.toEqual({ ok: false, error: FORBIDDEN });

    orderRepo.findOrderForUpdate.mockResolvedValue({
      ...assigned,
      status: "REINGRESO_GARANTIA_SERV",
    });
    await expect(
      changeOrderStatus(
        branchAdmin,
        "o1",
        change("REQUIRE_PARTS", null, "REINGRESO_GARANTIA_SERV"),
      ),
    ).resolves.toEqual({ ok: true, data: { status: "ESPERANDO_APROBACION" } });
    // Administrador de otra sucursal.
    await expect(
      changeOrderStatus(
        { ...branchAdmin, branchId: "b2" },
        "o1",
        change("REQUIRE_PARTS", null, "REINGRESO_GARANTIA_SERV"),
      ),
    ).resolves.toEqual({ ok: false, error: FORBIDDEN });
  });

  it("rechaza si la orden cambió mientras la persona la veía", async () => {
    orderRepo.findOrderForUpdate.mockResolvedValue({
      ...assigned,
      status: "EN_REPARACION",
    });
    await expect(
      changeOrderStatus(technician, "o1", change("DIRECT_SERVICE")),
    ).resolves.toEqual({ ok: false, error: ORDER_CHANGED });

    // Cambio simultáneo detectado al guardar (updateMany con el estado esperado).
    orderRepo.findOrderForUpdate.mockResolvedValue(assigned);
    orderRepo.changeOrderStatus.mockResolvedValue(false);
    await expect(
      changeOrderStatus(technician, "o1", change("DIRECT_SERVICE")),
    ).resolves.toEqual({ ok: false, error: ORDER_CHANGED });
  });

  it("no cambia el estado de una orden entregada o cerrada", async () => {
    orderRepo.findOrderForUpdate.mockResolvedValue({
      ...assigned,
      status: "ENTREGADO",
    });
    await expect(
      changeOrderStatus(
        technician,
        "o1",
        change("DIRECT_SERVICE", null, "ENTREGADO"),
      ),
    ).resolves.toEqual({ ok: false, error: STATUS_CHANGE_ON_FINISHED_ORDER });
  });

  it.each([
    ["CLASSIFY_MISUSE", "MISUSE", "DERIVADO_A_SERVICIO", "Mal uso"],
    [
      "CLASSIFY_SOFTWARE",
      "SOFTWARE",
      "DERIVADO_A_SERVICIO",
      "Problema de software/configuración",
    ],
    [
      "CLASSIFY_FACTORY_DEFECT",
      "FACTORY_DEFECT",
      "ENVIADO_A_STA",
      "Defecto de fábrica",
    ],
  ])(
    "la clasificación %s guarda la causa %s y el motivo (HU-17)",
    async (action, cause, to, label) => {
      orderRepo.findOrderForUpdate.mockResolvedValue({
        ...assigned,
        status: "EVALUACION_GARANTIA",
      });
      await expect(
        changeOrderStatus(
          technician,
          "o1",
          change(action, null, "EVALUACION_GARANTIA"),
        ),
      ).resolves.toMatchObject({
        ok: false,
        error: "Escribe el motivo de la clasificación.",
      });
      await expect(
        changeOrderStatus(
          technician,
          "o1",
          change(action, "Revisado.", "EVALUACION_GARANTIA"),
        ),
      ).resolves.toEqual({ ok: true, data: { status: to } });
      expect(orderRepo.changeOrderStatus).toHaveBeenCalledWith(
        expect.objectContaining({
          toStatus: to,
          warrantyCause: { cause, reason: "Revisado." },
          detail: `${label}: Revisado.`,
        }),
      );
    },
  );

  it("orden inexistente", async () => {
    orderRepo.findOrderForUpdate.mockResolvedValue(null);
    await expect(
      changeOrderStatus(technician, "x", change("DIRECT_SERVICE")),
    ).resolves.toMatchObject({ ok: false });
  });
});

describe("getTechnicianBoard (HU-14)", () => {
  const card = (id: string, status: OrderStatus) => ({
    id,
    number: `TRU-00000${id}`,
    type: "SERVICE",
    status,
    isPriority: false,
    reportedFault: "No enciende",
    equipmentType: { name: "Laptop" },
  });

  it("solo para el técnico, con sus órdenes activas", async () => {
    orderRepo.listBoardOrders.mockResolvedValue([]);
    await expect(getTechnicianBoard(branchAdmin)).resolves.toBeNull();
    await expect(getTechnicianBoard(demo)).resolves.toBeNull();
    await getTechnicianBoard(technician);
    expect(orderRepo.listBoardOrders).toHaveBeenCalledWith("t1", [
      "ENTREGADO",
      "CERRADO_NOTA_CREDITO",
    ]);
  });

  it("cada tarjeta trae solo las opciones válidas y las columnas sin acción van con candado", async () => {
    orderRepo.listBoardOrders.mockResolvedValue([
      card("1", "EN_DIAGNOSTICO"),
      card("2", "ESPERANDO_APROBACION"),
    ]);
    const board = await getTechnicianBoard(technician);
    expect(board?.cards[0]?.moves.map((m) => m.action)).toEqual([
      "DIRECT_SERVICE",
      "REQUIRE_QUOTE",
      "NO_SOLUTION",
    ]);
    expect(board?.cards[0]?.moves[2]?.detail?.label).toBe("Diagnóstico");
    // Esperando aprobación: le toca al cliente.
    expect(board?.cards[1]?.moves).toEqual([]);

    const locked = board?.tabs.flatMap((tab) =>
      tab.columns
        .filter((column) => column.locked)
        .map((column) => column.status),
    );
    expect(locked).toEqual([
      "REINGRESO_GARANTIA_SERV",
      "INGRESADO_GARANTIA",
      "EVALUACION_GARANTIA",
      "ESPERANDO_APROB_STA",
      "LISTO_ENTREGA_GARANTIA",
    ]);
  });

  it("separa las columnas en Servicio técnico y Garantías (RMA)", async () => {
    orderRepo.listBoardOrders.mockResolvedValue([]);
    const board = await getTechnicianBoard(technician);
    expect(
      board?.tabs.map((tab) => [
        tab.label,
        tab.columns.map((column) => column.status),
      ]),
    ).toEqual([
      [
        "Servicio técnico",
        [
          "REINGRESO_GARANTIA_SERV",
          "EN_DIAGNOSTICO",
          "EN_REPARACION",
          "ESPERANDO_APROBACION",
          "LISTO_PARA_ENTREGA",
        ],
      ],
      [
        "Garantías (RMA)",
        [
          "INGRESADO_GARANTIA",
          "EVALUACION_GARANTIA",
          "DERIVADO_A_SERVICIO",
          "ENVIADO_A_STA",
          "ESPERANDO_APROB_STA",
          "LISTO_ENTREGA_GARANTIA",
        ],
      ],
    ]);
  });
});

describe("deliverOrder (HU-15 y cobro de la HU-33)", () => {
  const ready = {
    id: "o1",
    number: "TRU-000001",
    status: "LISTO_PARA_ENTREGA",
    branchId: "b1",
    technicianId: "t1",
    technician: { name: "Luis Técnico" },
  };

  /** Lo que envía el formulario: el estado y el total que vio, y el método. */
  const delivery = (
    expectedStatus: OrderStatus,
    paymentMethod: "CASH" | "YAPE_PLIN" | null = "CASH",
    expectedTotalCents = 33000,
  ) => ({ expectedStatus, expectedTotalCents, paymentMethod });

  beforeEach(() => {
    orderRepo.findOrderForUpdate.mockResolvedValue(ready);
    orderRepo.deliverOrder.mockResolvedValue(true);
    workSettlement.getChargesForDelivery.mockResolvedValue({
      status: "ready",
      caseLabel: "Reparación ejecutada",
      lines: [],
      totalCents: 33000,
    });
  });

  it("pasa a ENTREGADO y cobra el total de la liquidación con su método (HU-15 criterio 2; HU-33 criterios 1 y 4)", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T04:30:00Z")); // 23:30 del 2 en Lima
    try {
      await expect(
        deliverOrder(branchAdmin, "o1", delivery("LISTO_PARA_ENTREGA")),
      ).resolves.toEqual({
        ok: true,
        data: { deliveredAt: new Date("2026-12-03T04:30:00Z") },
      });
      expect(orderRepo.deliverOrder).toHaveBeenCalledWith({
        orderId: "o1",
        actorId: "recepcion",
        expectedStatus: "LISTO_PARA_ENTREGA",
        toStatus: "ENTREGADO",
        deliveredAt: new Date("2026-12-03T04:30:00Z"),
        payment: { amount: "330.00", method: "CASH", branchId: "b1" },
        deliveryDetail: "Equipo entregado al cliente.",
        paymentDetail: `Cobro de ${formatPEN(33000)} en efectivo (reparación ejecutada).`,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("también desde LISTO_ENTREGA_GARANTIA", async () => {
    orderRepo.findOrderForUpdate.mockResolvedValue({
      ...ready,
      status: "LISTO_ENTREGA_GARANTIA",
    });
    await expect(
      deliverOrder(general, "o1", delivery("LISTO_ENTREGA_GARANTIA")),
    ).resolves.toMatchObject({ ok: true });
  });

  it("solo el administrador de la sucursal o el general; nunca técnico ni DEMO (criterio 1)", async () => {
    for (const [user, error] of [
      [{ ...branchAdmin, branchId: "b2" }, FORBIDDEN],
      [technician, FORBIDDEN],
      [demo, DEMO_READ_ONLY],
    ] as const) {
      await expect(
        deliverOrder(user, "o1", delivery("LISTO_PARA_ENTREGA")),
      ).resolves.toEqual({ ok: false, error });
    }
    expect(orderRepo.deliverOrder).not.toHaveBeenCalled();
  });

  it("solo desde los estados listos para entrega; ENTREGADO ya no cambia (criterios 1 y 4)", async () => {
    for (const status of [
      "EN_REPARACION",
      "ENVIADO_A_STA",
      "ENTREGADO",
      "CERRADO_NOTA_CREDITO",
    ]) {
      orderRepo.findOrderForUpdate.mockResolvedValue({ ...ready, status });
      await expect(
        deliverOrder(branchAdmin, "o1", delivery(status as OrderStatus)),
      ).resolves.toEqual({ ok: false, error: NOT_READY_FOR_DELIVERY });
    }
    expect(orderRepo.deliverOrder).not.toHaveBeenCalled();
  });

  it("rechaza si la orden cambió mientras el administrador la veía", async () => {
    await expect(
      deliverOrder(branchAdmin, "o1", delivery("LISTO_ENTREGA_GARANTIA")),
    ).resolves.toEqual({ ok: false, error: ORDER_CHANGED });

    orderRepo.deliverOrder.mockResolvedValue(false);
    await expect(
      deliverOrder(branchAdmin, "o1", delivery("LISTO_PARA_ENTREGA")),
    ).resolves.toEqual({ ok: false, error: ORDER_CHANGED });
  });

  it("con monto, sin método de pago no se confirma (HU-33, criterio 2)", async () => {
    await expect(
      deliverOrder(branchAdmin, "o1", delivery("LISTO_PARA_ENTREGA", null)),
    ).resolves.toEqual({
      ok: false,
      error: PAYMENT_METHOD_REQUIRED,
      fieldErrors: { paymentMethod: PAYMENT_METHOD_REQUIRED },
    });
    expect(orderRepo.deliverOrder).not.toHaveBeenCalled();
  });

  it("con total S/ 0 se entrega sin método de pago (HU-33, criterio 3)", async () => {
    workSettlement.getChargesForDelivery.mockResolvedValue({
      status: "ready",
      caseLabel: "Garantía aprobada por la marca",
      lines: [],
      totalCents: 0,
    });
    await expect(
      deliverOrder(
        branchAdmin,
        "o1",
        delivery("LISTO_PARA_ENTREGA", "YAPE_PLIN", 0),
      ),
    ).resolves.toMatchObject({ ok: true });
    expect(orderRepo.deliverOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        payment: { amount: "0.00", method: null, branchId: "b1" },
        deliveryDetail: "Equipo entregado al cliente. Sin cobro (S/ 0.00).",
        paymentDetail: null,
      }),
    );
  });

  it("si el total cambió o falta la liquidación, no entrega", async () => {
    await expect(
      deliverOrder(
        branchAdmin,
        "o1",
        delivery("LISTO_PARA_ENTREGA", "CASH", 30000),
      ),
    ).resolves.toEqual({ ok: false, error: CHARGES_CHANGED });

    workSettlement.getChargesForDelivery.mockResolvedValue({
      status: "missing",
    });
    await expect(
      deliverOrder(branchAdmin, "o1", delivery("LISTO_PARA_ENTREGA")),
    ).resolves.toEqual({ ok: false, error: SETTLEMENT_MISSING });
    expect(orderRepo.deliverOrder).not.toHaveBeenCalled();
  });

  it("orden inexistente", async () => {
    orderRepo.findOrderForUpdate.mockResolvedValue(null);
    await expect(
      deliverOrder(branchAdmin, "x", delivery("LISTO_PARA_ENTREGA")),
    ).resolves.toMatchObject({ ok: false });
  });

  it("después de la entrega, el detalle muestra el cobro a los administradores (HU-33, criterio 4)", async () => {
    const paidAt = new Date("2026-12-06T20:00:00Z");
    orderRepo.findOrderDetail.mockResolvedValue({
      ...storedOrder,
      status: "ENTREGADO",
      technicianId: "t1",
      deliveredAt: paidAt,
      paidAmount: { toFixed: (digits: number) => (330).toFixed(digits) },
      paymentMethod: "YAPE_PLIN",
      paidAt,
      paidBranch: { name: "Trujillo Centro" },
      paymentTakenBy: { name: "Recepción" },
    });
    const admin = await getOrderDetail(branchAdmin, "o1");
    if (admin.status !== "ok") throw new Error("se esperaba ok");
    expect(admin.order.payment).toEqual({
      amountCents: 33000,
      method: "Yape / Plin",
      paidAt,
      branchName: "Trujillo Centro",
      takenByName: "Recepción",
    });
    const tech = await getOrderDetail(technician, "o1");
    if (tech.status !== "ok") throw new Error("se esperaba ok");
    expect(tech.order.payment).toBeNull();
  });

  it("el detalle muestra Registrar entrega solo si está lista; DEMO deshabilitado", async () => {
    orderRepo.findOrderDetail.mockResolvedValue({
      ...storedOrder,
      status: "LISTO_PARA_ENTREGA",
    });
    const admin = await getOrderDetail(branchAdmin, "o1");
    if (admin.status !== "ok") throw new Error("se esperaba ok");
    expect(admin.order.permissions).toMatchObject({
      showDeliver: true,
      canDeliver: true,
    });

    const demoView = await getOrderDetail(demo, "o1");
    if (demoView.status !== "ok") throw new Error("se esperaba ok");
    expect(demoView.order.permissions).toMatchObject({
      showDeliver: true,
      canDeliver: false,
    });

    orderRepo.findOrderDetail.mockResolvedValue({
      ...storedOrder,
      status: "LISTO_PARA_ENTREGA",
      technicianId: "t1",
    });
    const tech = await getOrderDetail(technician, "o1");
    if (tech.status !== "ok") throw new Error("se esperaba ok");
    expect(tech.order.permissions.showDeliver).toBe(false);
  });
});

describe("editOrderDetails (corrección de datos de la orden)", () => {
  const stored = {
    id: "o1",
    status: "EN_DIAGNOSTICO",
    branchId: "b1",
    technicianId: "t1",
    equipmentTypeId: "desktop",
    brand: null,
    model: "OptiPlex",
    serialNumber: "ABC123",
    reportedFault: "No prende la PC.",
    equipmentType: { name: "Computadora de escritorio" },
  };
  const input = {
    equipmentTypeId: "desktop",
    brand: "Dell",
    model: "OptiPlex",
    serialNumber: "ABC124",
    reportedFault: "No prende la PC.",
    reason: "Se registró mal la serie.",
  };

  beforeEach(() => {
    orderRepo.findOrderForEdit.mockResolvedValue(stored);
    orderRepo.updateOrderDetails.mockResolvedValue(true);
  });

  it("guarda solo lo cambiado, con motivo y valores anterior y nuevo", async () => {
    await expect(editOrderDetails(branchAdmin, "o1", input)).resolves.toEqual({
      ok: true,
      data: null,
    });
    expect(orderRepo.updateOrderDetails).toHaveBeenCalledWith({
      orderId: "o1",
      actorId: "recepcion",
      finalStatuses: ["ENTREGADO", "CERRADO_NOTA_CREDITO"],
      expected: {
        equipmentTypeId: "desktop",
        brand: null,
        model: "OptiPlex",
        serialNumber: "ABC123",
        reportedFault: "No prende la PC.",
      },
      changes: {
        equipmentTypeId: "desktop",
        brand: "Dell",
        model: "OptiPlex",
        serialNumber: "ABC124",
        reportedFault: "No prende la PC.",
      },
      detail: [
        "Motivo: Se registró mal la serie.",
        "Marca: (vacío) → «Dell»",
        "N.° de serie: «ABC123» → «ABC124»",
      ].join("\n"),
    });
  });

  it("al cambiar el tipo de equipo, debe estar activo y el historial muestra los nombres", async () => {
    equipmentRepo.findEquipmentType.mockResolvedValue({
      id: "laptop",
      name: "Laptop",
      isActive: true,
    });
    await editOrderDetails(general, "o1", {
      ...input,
      brand: null,
      serialNumber: "ABC123",
      equipmentTypeId: "laptop",
    });
    expect(orderRepo.updateOrderDetails).toHaveBeenCalledWith(
      expect.objectContaining({
        detail:
          "Motivo: Se registró mal la serie.\nTipo de equipo: «Computadora de escritorio» → «Laptop»",
      }),
    );

    equipmentRepo.findEquipmentType.mockResolvedValue({
      id: "old",
      name: "Viejo",
      isActive: false,
    });
    await expect(
      editOrderDetails(general, "o1", { ...input, equipmentTypeId: "old" }),
    ).resolves.toMatchObject({
      ok: false,
      fieldErrors: { equipmentTypeId: expect.any(String) },
    });
  });

  it("sin cambios no guarda nada", async () => {
    await expect(
      editOrderDetails(branchAdmin, "o1", {
        ...input,
        brand: null,
        serialNumber: "ABC123",
      }),
    ).resolves.toEqual({ ok: false, error: NOTHING_TO_UPDATE });
    expect(orderRepo.updateOrderDetails).not.toHaveBeenCalled();
  });

  it("solo el administrador de la sucursal o el general; nunca técnico ni DEMO", async () => {
    for (const [user, error] of [
      [{ ...branchAdmin, branchId: "b2" }, FORBIDDEN],
      [technician, FORBIDDEN],
      [demo, DEMO_READ_ONLY],
    ] as const) {
      await expect(editOrderDetails(user, "o1", input)).resolves.toEqual({
        ok: false,
        error,
      });
    }
    expect(orderRepo.updateOrderDetails).not.toHaveBeenCalled();
  });

  it("solo en órdenes activas", async () => {
    for (const status of ["ENTREGADO", "CERRADO_NOTA_CREDITO"]) {
      orderRepo.findOrderForEdit.mockResolvedValue({ ...stored, status });
      await expect(editOrderDetails(general, "o1", input)).resolves.toEqual({
        ok: false,
        error: EDIT_ON_FINISHED_ORDER,
      });
    }
  });

  it("rechaza si la orden cambió mientras se corregía", async () => {
    orderRepo.updateOrderDetails.mockResolvedValue(false);
    await expect(editOrderDetails(general, "o1", input)).resolves.toEqual({
      ok: false,
      error: ORDER_CHANGED,
    });
  });

  it("orden inexistente", async () => {
    orderRepo.findOrderForEdit.mockResolvedValue(null);
    await expect(editOrderDetails(general, "x", input)).resolves.toMatchObject({
      ok: false,
    });
  });

  it("las opciones incluyen el tipo actual aunque esté desactivado; el técnico no las ve", async () => {
    equipmentRepo.listActiveEquipmentTypes.mockResolvedValue([
      { id: "laptop", name: "Laptop" },
    ]);
    await expect(getOrderEditOptions(branchAdmin, "o1")).resolves.toEqual([
      { id: "desktop", name: "Computadora de escritorio" },
      { id: "laptop", name: "Laptop" },
    ]);
    await expect(getOrderEditOptions(technician, "o1")).resolves.toBeNull();
  });
});

describe("garantía de producto al registrar la orden (HU-16)", () => {
  const purchase = {
    purchaseReceipt: "B001-123",
    purchaseDate: "2026-01-10",
    warrantyMonths: 12,
    warrantyException: false,
  };
  const warrantyInput = { ...input, type: "WARRANTY" as const };

  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("vigente: pasa a EVALUACION_GARANTIA y guarda los datos (criterios 1 y 2)", async () => {
    vi.setSystemTime(new Date("2026-12-02T15:00:00Z"));
    await createOrder(
      branchAdmin,
      { ...warrantyInput, warranty: purchase },
      [],
    );
    expect(orderRepo.createServiceOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "INGRESADO_GARANTIA",
        receivedAt: new Date("2026-12-02T15:00:00Z"),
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
      }),
    );
  });

  it("vencida: pasa a EN_DIAGNOSTICO como servicio técnico (criterio 3)", async () => {
    vi.setSystemTime(new Date("2027-01-11T15:00:00Z"));
    await createOrder(
      branchAdmin,
      { ...warrantyInput, warranty: purchase },
      [],
    );
    expect(orderRepo.createServiceOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        statusChange: {
          toStatus: "EN_DIAGNOSTICO",
          detail: "Garantía vencida el 10/01/2027: pasa a servicio técnico.",
        },
      }),
    );
  });

  it("vencida con excepción de la marca: pasa a EVALUACION_GARANTIA (criterio 4)", async () => {
    vi.setSystemTime(new Date("2027-01-11T15:00:00Z"));
    await createOrder(
      branchAdmin,
      { ...warrantyInput, warranty: { ...purchase, warrantyException: true } },
      [],
    );
    expect(orderRepo.createServiceOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        warranty: expect.objectContaining({ warrantyException: true }),
        statusChange: {
          toStatus: "EVALUACION_GARANTIA",
          detail:
            "Garantía vencida el 10/01/2027, con excepción aprobada por la marca.",
        },
      }),
    );
  });

  it("la excepción no se guarda si la garantía está vigente", async () => {
    vi.setSystemTime(new Date("2026-12-02T15:00:00Z"));
    await createOrder(
      branchAdmin,
      { ...warrantyInput, warranty: { ...purchase, warrantyException: true } },
      [],
    );
    expect(orderRepo.createServiceOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        warranty: expect.objectContaining({ warrantyException: false }),
      }),
    );
  });

  it("usa el día de ingreso en Lima: 23:30 del último día sigue vigente", async () => {
    // 2027-01-11 04:30 UTC = 2027-01-10 23:30 en Lima (último día de garantía).
    vi.setSystemTime(new Date("2027-01-11T04:30:00Z"));
    await createOrder(
      branchAdmin,
      { ...warrantyInput, warranty: purchase },
      [],
    );
    expect(orderRepo.createServiceOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        statusChange: expect.objectContaining({
          toStatus: "EVALUACION_GARANTIA",
        }),
      }),
    );
  });

  it("sin datos de compra no se registra una garantía", async () => {
    vi.setSystemTime(new Date("2026-12-02T15:00:00Z"));
    await expect(
      createOrder(branchAdmin, warrantyInput, []),
    ).resolves.toMatchObject({ ok: false });
    expect(orderRepo.createServiceOrder).not.toHaveBeenCalled();
  });
});

describe("registerWarrantyPurchase (HU-16, órdenes que ingresaron sin datos)", () => {
  const stored = {
    id: "o1",
    number: "SDU-000002",
    type: "WARRANTY",
    status: "INGRESADO_GARANTIA",
    receivedAt: new Date("2026-12-02T15:00:00Z"),
    branchId: "b1",
    technicianId: "t1",
    technician: { name: "Luis Técnico" },
  };
  const purchase = {
    purchaseReceipt: "F001-77",
    purchaseDate: "2026-01-10",
    warrantyMonths: 12,
    warrantyException: false,
  };

  beforeEach(() => {
    orderRepo.findOrderForUpdate.mockResolvedValue(stored);
    orderRepo.registerWarrantyPurchase.mockResolvedValue(true);
  });

  it("evalúa con la fecha de ingreso de la orden, no con la de hoy", async () => {
    vi.useFakeTimers();
    // Hoy ya venció (vencía el 10/01/2027), pero al ingresar (02/12/2026) seguía vigente.
    vi.setSystemTime(new Date("2027-07-01T15:00:00Z"));
    try {
      await expect(
        registerWarrantyPurchase(branchAdmin, "o1", purchase),
      ).resolves.toEqual({ ok: true, data: { status: "EVALUACION_GARANTIA" } });
    } finally {
      vi.useRealTimers();
    }
    expect(orderRepo.registerWarrantyPurchase).toHaveBeenCalledWith({
      orderId: "o1",
      actorId: "recepcion",
      warranty: {
        purchaseReceipt: "F001-77",
        purchaseDate: new Date("2026-01-10T00:00:00Z"),
        warrantyMonths: 12,
        warrantyException: false,
      },
      fromStatus: "INGRESADO_GARANTIA",
      toStatus: "EVALUACION_GARANTIA",
      detail: "Garantía vigente hasta el 10/01/2027.",
    });
  });

  it("la compra no puede ser posterior al ingreso", async () => {
    await expect(
      registerWarrantyPurchase(branchAdmin, "o1", {
        ...purchase,
        purchaseDate: "2026-12-05",
      }),
    ).resolves.toEqual({
      ok: false,
      error: PURCHASE_AFTER_INTAKE,
      fieldErrors: { purchaseDate: PURCHASE_AFTER_INTAKE },
    });
  });

  it("solo en garantías en INGRESADO_GARANTIA", async () => {
    for (const changes of [
      { status: "EVALUACION_GARANTIA" },
      { type: "SERVICE", status: "INGRESADO" },
    ]) {
      orderRepo.findOrderForUpdate.mockResolvedValue({ ...stored, ...changes });
      await expect(
        registerWarrantyPurchase(branchAdmin, "o1", purchase),
      ).resolves.toEqual({ ok: false, error: WARRANTY_ALREADY_REGISTERED });
    }
    expect(orderRepo.registerWarrantyPurchase).not.toHaveBeenCalled();
  });

  it("solo el administrador de la sucursal o el general; nunca técnico ni DEMO", async () => {
    for (const [user, error] of [
      [{ ...branchAdmin, branchId: "b2" }, FORBIDDEN],
      [technician, FORBIDDEN],
      [demo, DEMO_READ_ONLY],
    ] as const) {
      await expect(
        registerWarrantyPurchase(user, "o1", purchase),
      ).resolves.toEqual({ ok: false, error });
    }
  });

  it("rechaza si la orden cambió mientras tanto", async () => {
    orderRepo.registerWarrantyPurchase.mockResolvedValue(false);
    await expect(
      registerWarrantyPurchase(general, "o1", purchase),
    ).resolves.toEqual({ ok: false, error: ORDER_CHANGED });
  });

  it("el detalle muestra la vigencia y el botón solo cuando faltan los datos", async () => {
    orderRepo.findOrderDetail.mockResolvedValue({
      ...storedOrder,
      type: "WARRANTY",
      status: "INGRESADO_GARANTIA",
    });
    const pending = await getOrderDetail(branchAdmin, "o1");
    if (pending.status !== "ok") throw new Error("se esperaba ok");
    expect(pending.order.warranty).toBeNull();
    expect(pending.order.permissions).toMatchObject({
      showWarrantyPurchase: true,
      canWarrantyPurchase: true,
    });

    orderRepo.findOrderDetail.mockResolvedValue({
      ...storedOrder,
      type: "WARRANTY",
      status: "EN_DIAGNOSTICO",
      purchaseReceipt: "B001-1",
      purchaseDate: new Date("2025-01-10T00:00:00Z"),
      warrantyMonths: 6,
      warrantyException: false,
    });
    const expired = await getOrderDetail(branchAdmin, "o1");
    if (expired.status !== "ok") throw new Error("se esperaba ok");
    expect(expired.order.warranty).toEqual({
      purchaseReceipt: "B001-1",
      purchaseDate: "10/01/2025",
      warrantyMonths: 6,
      expiresOn: "10/07/2025",
      isValid: false,
      exception: false,
    });
    expect(expired.order.permissions.showWarrantyPurchase).toBe(false);
  });
});

describe("revertOrderStatus (deshacer el último cambio, solo ADMIN_GENERAL)", () => {
  const stored = {
    id: "o1",
    number: "TRU-000001",
    type: "SERVICE",
    status: "EN_DIAGNOSTICO",
    receivedAt: new Date("2026-12-01T15:00:00Z"),
    branchId: "b1",
    technicianId: "t1",
    technician: { name: "Luis Técnico" },
  };
  const history = [
    { type: "CREATED", toStatus: "INGRESADO" },
    { type: "STATUS_CHANGED", toStatus: "EN_DIAGNOSTICO" },
  ];
  const input = {
    expectedStatus: "EN_DIAGNOSTICO" as const,
    reason: "Se asignó al técnico equivocado.",
  };

  beforeEach(() => {
    orderRepo.findOrderForUpdate.mockResolvedValue(stored);
    orderRepo.listStatusEvents.mockResolvedValue(history);
    orderRepo.revertOrderStatus.mockResolvedValue(true);
  });

  it("vuelve al estado anterior, limpia lo que guardó ese paso y registra el motivo", async () => {
    await expect(revertOrderStatus(general, "o1", input)).resolves.toEqual({
      ok: true,
      data: { status: "INGRESADO" },
    });
    expect(orderRepo.revertOrderStatus).toHaveBeenCalledWith({
      orderId: "o1",
      actorId: "admin",
      fromStatus: "EN_DIAGNOSTICO",
      toStatus: "INGRESADO",
      cleanup: { technicianId: null },
      clearSettlement: false,
      detail:
        "Motivo: Se asignó al técnico equivocado.\nSe quita el técnico asignado.",
    });
  });

  it("al deshacer el paso a Listo para entrega borra la liquidación (HU-31)", async () => {
    orderRepo.findOrderForUpdate.mockResolvedValue({
      ...storedOrder,
      status: "LISTO_PARA_ENTREGA",
    });
    orderRepo.listStatusEvents.mockResolvedValue([
      { type: "CREATED", toStatus: "INGRESADO" },
      { type: "STATUS_CHANGED", toStatus: "EN_DIAGNOSTICO" },
      { type: "STATUS_CHANGED", toStatus: "EN_REPARACION" },
      { type: "STATUS_CHANGED", toStatus: "LISTO_PARA_ENTREGA" },
    ]);
    await expect(
      revertOrderStatus(general, "o1", {
        expectedStatus: "LISTO_PARA_ENTREGA",
        reason: "Faltó registrar un repuesto.",
      }),
    ).resolves.toEqual({ ok: true, data: { status: "EN_REPARACION" } });
    expect(orderRepo.revertOrderStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        toStatus: "EN_REPARACION",
        clearSettlement: true,
        detail: `Motivo: Faltó registrar un repuesto.\n${SETTLEMENT_REVERT_EFFECT}`,
      }),
    );
  });

  it("solo el ADMIN_GENERAL; DEMO, administrador de sucursal y técnico no", async () => {
    await expect(revertOrderStatus(demo, "o1", input)).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    for (const user of [branchAdmin, technician]) {
      await expect(revertOrderStatus(user, "o1", input)).resolves.toEqual({
        ok: false,
        error: ONLY_GENERAL_ADMIN_REVERTS,
      });
    }
    expect(orderRepo.revertOrderStatus).not.toHaveBeenCalled();
  });

  it("no en órdenes entregadas o cerradas", async () => {
    for (const status of ["ENTREGADO", "CERRADO_NOTA_CREDITO"]) {
      orderRepo.findOrderForUpdate.mockResolvedValue({ ...stored, status });
      await expect(
        revertOrderStatus(general, "o1", {
          ...input,
          expectedStatus: status as OrderStatus,
        }),
      ).resolves.toEqual({ ok: false, error: REVERT_ON_FINISHED_ORDER });
    }
  });

  it("sin cambio que deshacer o si la orden cambió mientras tanto", async () => {
    orderRepo.listStatusEvents.mockResolvedValue([history[0]]);
    orderRepo.findOrderForUpdate.mockResolvedValue({
      ...stored,
      status: "INGRESADO",
    });
    await expect(
      revertOrderStatus(general, "o1", {
        ...input,
        expectedStatus: "INGRESADO",
      }),
    ).resolves.toEqual({ ok: false, error: NOTHING_TO_REVERT });

    orderRepo.findOrderForUpdate.mockResolvedValue(stored);
    orderRepo.listStatusEvents.mockResolvedValue(history);
    await expect(
      revertOrderStatus(general, "o1", {
        ...input,
        expectedStatus: "EN_REPARACION",
      }),
    ).resolves.toEqual({ ok: false, error: ORDER_CHANGED });

    orderRepo.revertOrderStatus.mockResolvedValue(false);
    await expect(revertOrderStatus(general, "o1", input)).resolves.toEqual({
      ok: false,
      error: ORDER_CHANGED,
    });
  });

  it("el detalle ofrece deshacer al ADMIN_GENERAL; a DEMO deshabilitado; a nadie más", async () => {
    orderRepo.findOrderDetail.mockResolvedValue({
      ...storedOrder,
      status: "EVALUACION_GARANTIA",
      type: "WARRANTY",
      events: [
        { type: "STATUS_CHANGED", toStatus: "EVALUACION_GARANTIA" },
        { type: "CREATED", toStatus: "INGRESADO_GARANTIA" },
      ].map((event, index) => ({
        id: `e${index}`,
        detail: null,
        fromStatus: null,
        createdAt: new Date("2026-12-01T15:00:00Z"),
        actor: { name: "Dueño" },
        ...event,
      })),
    });
    const admin = await getOrderDetail(general, "o1");
    if (admin.status !== "ok") throw new Error("se esperaba ok");
    expect(admin.order.revert).toEqual({
      to: "INGRESADO_GARANTIA",
      effect: "Se borran los datos de compra de la garantía.",
    });
    expect(admin.order.permissions).toMatchObject({
      showRevert: true,
      canRevert: true,
    });

    const demoView = await getOrderDetail(demo, "o1");
    if (demoView.status !== "ok") throw new Error("se esperaba ok");
    expect(demoView.order.permissions).toMatchObject({
      showRevert: true,
      canRevert: false,
    });

    const branch = await getOrderDetail(branchAdmin, "o1");
    if (branch.status !== "ok") throw new Error("se esperaba ok");
    expect(branch.order.revert).toBeNull();
    expect(branch.order.permissions.showRevert).toBe(false);
  });
});

describe("registerStaShipment (HU-18)", () => {
  const stored = {
    id: "o1",
    status: "ENVIADO_A_STA",
    receivedAt: new Date("2026-12-02T15:00:00Z"),
    branchId: "b1",
    staName: null,
    staSentAt: null,
  };
  const shipment = { staName: "Servitec Lima", staSentAt: "2026-12-03" };

  beforeEach(() => {
    orderRepo.findOrderForShipment.mockResolvedValue(stored);
    orderRepo.registerStaShipment.mockResolvedValue(true);
  });

  it("registra el STA y la fecha sin cambiar el estado, con historial", async () => {
    await expect(
      registerStaShipment(branchAdmin, "o1", shipment),
    ).resolves.toEqual({ ok: true, data: null });
    expect(orderRepo.registerStaShipment).toHaveBeenCalledWith({
      orderId: "o1",
      actorId: "recepcion",
      expected: { staName: null, staSentAt: null },
      staName: "Servitec Lima",
      staSentAt: new Date("2026-12-03T00:00:00Z"),
      detail: "Enviado a Servitec Lima, el 03/12/2026.",
    });
  });

  it("corrige un envío ya registrado y deja el dato anterior en el historial", async () => {
    const sentAt = new Date("2026-12-03T00:00:00Z");
    orderRepo.findOrderForShipment.mockResolvedValue({
      ...stored,
      staName: "Servitec",
      staSentAt: sentAt,
    });
    await expect(
      registerStaShipment(general, "o1", {
        staName: "Servitec Lima",
        staSentAt: "2026-12-04",
      }),
    ).resolves.toEqual({ ok: true, data: null });
    expect(orderRepo.registerStaShipment).toHaveBeenCalledWith(
      expect.objectContaining({
        expected: { staName: "Servitec", staSentAt: sentAt },
        detail:
          "Envío corregido: Servitec Lima, el 04/12/2026 (antes: Servitec, el 03/12/2026).",
      }),
    );
  });

  it("sin cambios no guarda nada", async () => {
    orderRepo.findOrderForShipment.mockResolvedValue({
      ...stored,
      staName: "Servitec Lima",
      staSentAt: new Date("2026-12-03T00:00:00Z"),
    });
    await expect(
      registerStaShipment(branchAdmin, "o1", shipment),
    ).resolves.toEqual({ ok: false, error: NOTHING_TO_UPDATE });
    expect(orderRepo.registerStaShipment).not.toHaveBeenCalled();
  });

  it("la fecha de envío no puede ser anterior al ingreso en Lima", async () => {
    // Ingresó el 02/12 a las 23:30 en Lima (ya 03/12 en UTC).
    orderRepo.findOrderForShipment.mockResolvedValue({
      ...stored,
      receivedAt: new Date("2026-12-03T04:30:00Z"),
    });
    await expect(
      registerStaShipment(branchAdmin, "o1", {
        ...shipment,
        staSentAt: "2026-12-01",
      }),
    ).resolves.toEqual({
      ok: false,
      error: SHIPMENT_BEFORE_INTAKE,
      fieldErrors: { staSentAt: SHIPMENT_BEFORE_INTAKE },
    });
    // El mismo día del ingreso en Lima sí se permite.
    await expect(
      registerStaShipment(branchAdmin, "o1", {
        ...shipment,
        staSentAt: "2026-12-02",
      }),
    ).resolves.toEqual({ ok: true, data: null });
  });

  it("solo en Enviado a la marca", async () => {
    orderRepo.findOrderForShipment.mockResolvedValue({
      ...stored,
      status: "LISTO_ENTREGA_GARANTIA",
    });
    await expect(
      registerStaShipment(branchAdmin, "o1", shipment),
    ).resolves.toEqual({ ok: false, error: SHIPMENT_NOT_AT_STA });
  });

  it("demo, técnico y administrador de otra sucursal no pueden", async () => {
    await expect(registerStaShipment(demo, "o1", shipment)).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    await expect(
      registerStaShipment(technician, "o1", shipment),
    ).resolves.toEqual({ ok: false, error: FORBIDDEN });
    await expect(
      registerStaShipment({ ...branchAdmin, branchId: "b9" }, "o1", shipment),
    ).resolves.toEqual({ ok: false, error: FORBIDDEN });
    expect(orderRepo.registerStaShipment).not.toHaveBeenCalled();
  });

  it("si otra persona cambió la orden mientras tanto, se rechaza", async () => {
    orderRepo.registerStaShipment.mockResolvedValue(false);
    await expect(
      registerStaShipment(branchAdmin, "o1", shipment),
    ).resolves.toEqual({ ok: false, error: ORDER_CHANGED });
  });

  it("orden inexistente", async () => {
    orderRepo.findOrderForShipment.mockResolvedValue(null);
    await expect(
      registerStaShipment(general, "x", shipment),
    ).resolves.toMatchObject({ ok: false });
  });
});

describe("getOrderDetail: envío a la marca (HU-18)", () => {
  it("por enviar: el administrador puede registrarlo; el técnico solo lo ve", async () => {
    orderRepo.findOrderDetail.mockResolvedValue({
      ...storedOrder,
      type: "WARRANTY",
      status: "ENVIADO_A_STA",
      technicianId: "t1",
    });
    const admin = await getOrderDetail(branchAdmin, "o1");
    if (admin.status !== "ok") throw new Error("se esperaba ok");
    expect(admin.order.staShipment).toEqual({
      state: "PENDING",
      staName: null,
      sentAt: null,
      sentOn: null,
      resolution: null,
      returnedOn: null,
      quote: null,
      managementFeeCents: null,
      suggestedManagementFeeCents: null,
      creditNote: null,
    });
    // Sin envío registrado todavía no se registra la respuesta (HU-19).
    expect(admin.order.permissions.showStaReturn).toBe(false);
    expect(admin.order.permissions.showStaShipment).toBe(true);
    expect(admin.order.permissions.canStaShipment).toBe(true);

    const tech = await getOrderDetail(technician, "o1");
    if (tech.status !== "ok") throw new Error("se esperaba ok");
    expect(tech.order.staShipment?.state).toBe("PENDING");
    expect(tech.order.permissions.showStaShipment).toBe(false);

    const demoView = await getOrderDetail(demo, "o1");
    if (demoView.status !== "ok") throw new Error("se esperaba ok");
    expect(demoView.order.permissions.showStaShipment).toBe(true);
    expect(demoView.order.permissions.canStaShipment).toBe(false);
  });

  it("en la marca muestra el STA y la fecha; después de la respuesta queda sin estado ni botón", async () => {
    const sent = {
      ...storedOrder,
      type: "WARRANTY",
      status: "ENVIADO_A_STA",
      staName: "Servitec Lima",
      staSentAt: new Date("2026-12-03T00:00:00Z"),
    };
    orderRepo.findOrderDetail.mockResolvedValue(sent);
    const inBrand = await getOrderDetail(general, "o1");
    if (inBrand.status !== "ok") throw new Error("se esperaba ok");
    expect(inBrand.order.staShipment).toEqual({
      state: "SENT",
      staName: "Servitec Lima",
      sentAt: "2026-12-03",
      sentOn: "03/12/2026",
      resolution: null,
      returnedOn: null,
      quote: null,
      managementFeeCents: null,
      // Precarga la gestión global en "Registrar respuesta de la marca".
      suggestedManagementFeeCents: 5000,
      creditNote: null,
    });
    // HU-19: ya en la marca, el administrador registra la respuesta.
    expect(inBrand.order.permissions.showStaReturn).toBe(true);
    expect(inBrand.order.permissions.canStaReturn).toBe(true);
    const demoView = await getOrderDetail(demo, "o1");
    if (demoView.status !== "ok") throw new Error("se esperaba ok");
    expect(demoView.order.permissions.showStaReturn).toBe(true);
    expect(demoView.order.permissions.canStaReturn).toBe(false);

    orderRepo.findOrderDetail.mockResolvedValue({
      ...sent,
      status: "LISTO_ENTREGA_GARANTIA",
      staResolution: "USER_FAULT",
      staReturnedAt: new Date("2026-12-10T00:00:00Z"),
    });
    const returned = await getOrderDetail(general, "o1");
    if (returned.status !== "ok") throw new Error("se esperaba ok");
    expect(returned.order.staShipment?.state).toBeNull();
    expect(returned.order.staShipment?.staName).toBe("Servitec Lima");
    expect(returned.order.staShipment?.resolution).toBe("Falla de usuario");
    expect(returned.order.staShipment?.returnedOn).toBe("10/12/2026");
    expect(returned.order.permissions.showStaShipment).toBe(false);
    expect(returned.order.permissions.showStaReturn).toBe(false);
  });

  it("sin envío y fuera de Enviado a la marca no hay panel", async () => {
    orderRepo.findOrderDetail.mockResolvedValue(storedOrder);
    const result = await getOrderDetail(general, "o1");
    if (result.status !== "ok") throw new Error("se esperaba ok");
    expect(result.order.staShipment).toBeNull();
  });
});

describe("registerStaReturn (HU-19)", () => {
  const sentAt = new Date("2026-12-03T00:00:00Z");
  const stored = {
    id: "o1",
    status: "ENVIADO_A_STA",
    receivedAt: new Date("2026-12-02T15:00:00Z"),
    branchId: "b1",
    staName: "Servitec Lima",
    staSentAt: sentAt,
    managementFeeOverride: null,
  };

  beforeEach(() => {
    orderRepo.findOrderForShipment.mockResolvedValue(stored);
    orderRepo.registerStaReturn.mockResolvedValue(true);
  });

  it("con garantía aprobada pasa a LISTO_ENTREGA_GARANTIA y guarda la resolución y la fecha, sin gestión", async () => {
    await expect(
      registerStaReturn(branchAdmin, "o1", {
        resolution: "WARRANTY_APPROVED",
        returnedAt: "2026-12-10",
      }),
    ).resolves.toEqual({
      ok: true,
      data: { status: "LISTO_ENTREGA_GARANTIA" },
    });
    expect(orderRepo.registerStaReturn).toHaveBeenCalledWith({
      orderId: "o1",
      actorId: "recepcion",
      expectedSentAt: sentAt,
      resolution: "WARRANTY_APPROVED",
      returnedAt: new Date("2026-12-10T00:00:00Z"),
      toStatus: "LISTO_ENTREGA_GARANTIA",
      detail: "Garantía aprobada (reparado o cambiado). Retorno el 10/12/2026.",
      management: null,
    });
  });

  it("con falla de usuario guarda la gestión del STA y, si cambia, el ajuste de tarifa", async () => {
    await expect(
      registerStaReturn(branchAdmin, "o1", {
        resolution: "USER_FAULT",
        returnedAt: "2026-12-10",
        managementFee: 8000,
      }),
    ).resolves.toEqual({
      ok: true,
      data: { status: "LISTO_ENTREGA_GARANTIA" },
    });
    expect(orderRepo.registerStaReturn).toHaveBeenCalledWith({
      orderId: "o1",
      actorId: "recepcion",
      expectedSentAt: sentAt,
      resolution: "USER_FAULT",
      returnedAt: new Date("2026-12-10T00:00:00Z"),
      toStatus: "LISTO_ENTREGA_GARANTIA",
      detail: `Falla de usuario. Retorno el 10/12/2026. Gestión de garantía: ${formatPEN(8000)}.`,
      management: {
        amount: "80.00",
        adjustedDetail: `Monto de gestión: de ${formatPEN(5000)} a ${formatPEN(8000)}. Motivo: tarifa de gestión de Servitec Lima.`,
      },
    });
  });

  it("si la gestión no cambia (la de la orden o la global), no hay ajuste de tarifa", async () => {
    await registerStaReturn(general, "o1", {
      resolution: "USER_FAULT",
      returnedAt: "2026-12-10",
      managementFee: 5000,
    });
    expect(orderRepo.registerStaReturn).toHaveBeenLastCalledWith(
      expect.objectContaining({
        management: { amount: "50.00", adjustedDetail: null },
      }),
    );

    // La orden ya tenía su propia gestión: se compara con esa.
    orderRepo.findOrderForShipment.mockResolvedValue({
      ...stored,
      managementFeeOverride: {
        toFixed: (digits: number) => (0).toFixed(digits),
      },
    });
    await registerStaReturn(general, "o1", {
      resolution: "USER_FAULT",
      returnedAt: "2026-12-10",
      managementFee: 0,
    });
    expect(orderRepo.registerStaReturn).toHaveBeenLastCalledWith(
      expect.objectContaining({
        management: { amount: "0.00", adjustedDetail: null },
      }),
    );
  });

  it("falla de usuario sin gestión se rechaza", async () => {
    await expect(
      registerStaReturn(general, "o1", {
        resolution: "USER_FAULT",
        returnedAt: "2026-12-10",
      }),
    ).resolves.toEqual({
      ok: false,
      error: STA_MANAGEMENT_REQUIRED,
      fieldErrors: { managementFee: STA_MANAGEMENT_REQUIRED },
    });
    expect(orderRepo.registerStaReturn).not.toHaveBeenCalled();
  });

  it("la fecha de retorno no puede ser anterior al envío (el mismo día sí)", async () => {
    const error =
      "La fecha de retorno no puede ser anterior a la fecha de envío (03/12/2026).";
    await expect(
      registerStaReturn(general, "o1", {
        resolution: "USER_FAULT",
        returnedAt: "2026-12-02",
        managementFee: 5000,
      }),
    ).resolves.toEqual({
      ok: false,
      error,
      fieldErrors: { returnedAt: error },
    });
    await expect(
      registerStaReturn(general, "o1", {
        resolution: "USER_FAULT",
        returnedAt: "2026-12-03",
        managementFee: 5000,
      }),
    ).resolves.toMatchObject({ ok: true });
  });

  it("primero se registra el envío, y solo en Enviado a la marca", async () => {
    orderRepo.findOrderForShipment.mockResolvedValue({
      ...stored,
      staName: null,
      staSentAt: null,
    });
    const input = {
      resolution: "WARRANTY_APPROVED",
      returnedAt: "2026-12-10",
    } as const;
    await expect(registerStaReturn(general, "o1", input)).resolves.toEqual({
      ok: false,
      error: RETURN_BEFORE_SHIPMENT,
    });
    orderRepo.findOrderForShipment.mockResolvedValue({
      ...stored,
      status: "LISTO_ENTREGA_GARANTIA",
    });
    await expect(registerStaReturn(general, "o1", input)).resolves.toEqual({
      ok: false,
      error: RETURN_NOT_AT_STA,
    });
    expect(orderRepo.registerStaReturn).not.toHaveBeenCalled();
  });

  it("demo, técnico y administrador de otra sucursal no pueden", async () => {
    const input = {
      resolution: "WARRANTY_APPROVED",
      returnedAt: "2026-12-10",
    } as const;
    await expect(registerStaReturn(demo, "o1", input)).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    await expect(registerStaReturn(technician, "o1", input)).resolves.toEqual({
      ok: false,
      error: FORBIDDEN,
    });
    await expect(
      registerStaReturn({ ...branchAdmin, branchId: "b9" }, "o1", input),
    ).resolves.toEqual({ ok: false, error: FORBIDDEN });
    expect(orderRepo.registerStaReturn).not.toHaveBeenCalled();
  });

  it("si otra persona cambió la orden mientras tanto, se rechaza", async () => {
    orderRepo.registerStaReturn.mockResolvedValue(false);
    await expect(
      registerStaReturn(general, "o1", {
        resolution: "USER_FAULT",
        returnedAt: "2026-12-10",
        managementFee: 5000,
      }),
    ).resolves.toEqual({ ok: false, error: ORDER_CHANGED });
  });
});

describe("registerStaExternalQuote (HU-28)", () => {
  const sentAt = new Date("2026-12-03T00:00:00Z");
  const stored = {
    id: "o1",
    status: "ENVIADO_A_STA",
    receivedAt: new Date("2026-12-02T15:00:00Z"),
    branchId: "b1",
    staName: "Servitec Lima",
    staSentAt: sentAt,
    managementFeeOverride: null,
  };

  beforeEach(() => {
    orderRepo.findOrderForShipment.mockResolvedValue(stored);
    orderRepo.registerStaExternalQuote.mockResolvedValue(true);
  });

  it("pasa a ESPERANDO_APROB_STA y guarda el monto con el historial (criterio 1)", async () => {
    await expect(
      registerStaExternalQuote(branchAdmin, "o1", {
        amount: 35050,
        managementFee: 7000,
      }),
    ).resolves.toEqual({ ok: true, data: { status: "ESPERANDO_APROB_STA" } });
    expect(orderRepo.registerStaExternalQuote).toHaveBeenCalledWith({
      orderId: "o1",
      actorId: "recepcion",
      expectedSentAt: sentAt,
      amount: "350.50",
      toStatus: "ESPERANDO_APROB_STA",
      detail: `Cotización externa: reparación de la marca por ${formatPEN(35050)}. Gestión de garantía: ${formatPEN(7000)}.`,
      management: {
        amount: "70.00",
        adjustedDetail: `Monto de gestión: de ${formatPEN(5000)} a ${formatPEN(7000)}. Motivo: tarifa de gestión de Servitec Lima.`,
      },
    });
  });

  it("primero se registra el envío, y solo en Enviado a la marca", async () => {
    orderRepo.findOrderForShipment.mockResolvedValue({
      ...stored,
      staName: null,
      staSentAt: null,
    });
    await expect(
      registerStaExternalQuote(general, "o1", {
        amount: 10000,
        managementFee: 5000,
      }),
    ).resolves.toEqual({ ok: false, error: RETURN_BEFORE_SHIPMENT });

    orderRepo.findOrderForShipment.mockResolvedValue({
      ...stored,
      status: "ESPERANDO_APROB_STA",
    });
    await expect(
      registerStaExternalQuote(general, "o1", {
        amount: 10000,
        managementFee: 5000,
      }),
    ).resolves.toEqual({ ok: false, error: RETURN_NOT_AT_STA });
    expect(orderRepo.registerStaExternalQuote).not.toHaveBeenCalled();
  });

  it("demo, técnico y administrador de otra sucursal no pueden", async () => {
    const input = { amount: 10000, managementFee: 5000 };
    await expect(registerStaExternalQuote(demo, "o1", input)).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    await expect(
      registerStaExternalQuote(technician, "o1", input),
    ).resolves.toEqual({ ok: false, error: FORBIDDEN });
    await expect(
      registerStaExternalQuote({ ...branchAdmin, branchId: "b9" }, "o1", input),
    ).resolves.toEqual({ ok: false, error: FORBIDDEN });
    expect(orderRepo.registerStaExternalQuote).not.toHaveBeenCalled();
  });

  it("si otra persona cambió la orden mientras tanto, se rechaza", async () => {
    orderRepo.registerStaExternalQuote.mockResolvedValue(false);
    await expect(
      registerStaExternalQuote(general, "o1", {
        amount: 10000,
        managementFee: 5000,
      }),
    ).resolves.toEqual({ ok: false, error: ORDER_CHANGED });
  });
});

describe("registerStaCreditNote (HU-29)", () => {
  const sentAt = new Date("2026-12-03T00:00:00Z");
  const stored = {
    id: "o1",
    status: "ENVIADO_A_STA",
    receivedAt: new Date("2026-12-02T15:00:00Z"),
    branchId: "b1",
    staName: "Servitec Lima",
    staSentAt: sentAt,
    managementFeeOverride: null,
  };
  const exchange = {
    creditNoteType: "PRODUCT_EXCHANGE",
    product: "Laptop HP 15 equivalente",
  } as const;

  beforeEach(() => {
    orderRepo.findOrderForShipment.mockResolvedValue(stored);
    orderRepo.registerStaCreditNote.mockResolvedValue(true);
  });

  it("canje por producto equivalente: cierra la orden con el producto en el historial", async () => {
    await expect(
      registerStaCreditNote(branchAdmin, "o1", exchange),
    ).resolves.toEqual({ ok: true, data: { status: "CERRADO_NOTA_CREDITO" } });
    expect(orderRepo.registerStaCreditNote).toHaveBeenCalledWith({
      orderId: "o1",
      actorId: "recepcion",
      expectedSentAt: sentAt,
      toStatus: "CERRADO_NOTA_CREDITO",
      creditNote: {
        type: "PRODUCT_EXCHANGE",
        product: "Laptop HP 15 equivalente",
      },
      detail:
        "Nota de crédito: canje por producto equivalente (Laptop HP 15 equivalente).",
    });
  });

  it("saldo a favor: cierra la orden con el monto en el historial", async () => {
    await expect(
      registerStaCreditNote(general, "o1", {
        creditNoteType: "CREDIT_BALANCE",
        balance: 120050,
      }),
    ).resolves.toEqual({ ok: true, data: { status: "CERRADO_NOTA_CREDITO" } });
    expect(orderRepo.registerStaCreditNote).toHaveBeenCalledWith(
      expect.objectContaining({
        creditNote: { type: "CREDIT_BALANCE", amount: "1200.50" },
        detail: `Nota de crédito: saldo a favor de ${formatPEN(120050)}.`,
      }),
    );
  });

  it("primero se registra el envío, y solo en Enviado a la marca", async () => {
    orderRepo.findOrderForShipment.mockResolvedValue({
      ...stored,
      staName: null,
      staSentAt: null,
    });
    await expect(
      registerStaCreditNote(general, "o1", exchange),
    ).resolves.toEqual({ ok: false, error: RETURN_BEFORE_SHIPMENT });

    // Ya cerrada (u otro estado): no admite otra resolución.
    orderRepo.findOrderForShipment.mockResolvedValue({
      ...stored,
      status: "CERRADO_NOTA_CREDITO",
    });
    await expect(
      registerStaCreditNote(general, "o1", exchange),
    ).resolves.toEqual({ ok: false, error: RETURN_NOT_AT_STA });
    expect(orderRepo.registerStaCreditNote).not.toHaveBeenCalled();
  });

  it("demo, técnico y administrador de otra sucursal no pueden", async () => {
    await expect(registerStaCreditNote(demo, "o1", exchange)).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    await expect(
      registerStaCreditNote(technician, "o1", exchange),
    ).resolves.toEqual({ ok: false, error: FORBIDDEN });
    await expect(
      registerStaCreditNote({ ...branchAdmin, branchId: "b9" }, "o1", exchange),
    ).resolves.toEqual({ ok: false, error: FORBIDDEN });
    expect(orderRepo.registerStaCreditNote).not.toHaveBeenCalled();
  });

  it("si otra persona cambió la orden mientras tanto, se rechaza", async () => {
    orderRepo.registerStaCreditNote.mockResolvedValue(false);
    await expect(
      registerStaCreditNote(general, "o1", exchange),
    ).resolves.toEqual({ ok: false, error: ORDER_CHANGED });
  });
});

describe("getOrderDetail: nota de crédito (HU-29)", () => {
  const closed = {
    ...storedOrder,
    type: "WARRANTY",
    status: "CERRADO_NOTA_CREDITO",
    staName: "Servitec Lima",
    staSentAt: new Date("2026-12-03T00:00:00Z"),
    staResolution: "CREDIT_NOTE",
    creditNoteType: "CREDIT_BALANCE",
    creditNoteAmount: { toFixed: (digits: number) => (1200).toFixed(digits) },
  };

  it("muestra cómo se aplicó y ya no ofrece acciones (criterio 3)", async () => {
    orderRepo.findOrderDetail.mockResolvedValue(closed);
    const result = await getOrderDetail(general, "o1");
    if (result.status !== "ok") throw new Error("se esperaba ok");
    expect(result.order.staShipment).toMatchObject({
      state: null,
      resolution: "Nota de crédito",
      creditNote: {
        type: "Saldo a favor",
        product: null,
        amountCents: 120000,
      },
    });
    expect(result.order.permissions).toMatchObject({
      showStaReturn: false,
      showStaShipment: false,
      showTransfer: false,
      showRevert: false,
      showEdit: false,
      showDeliver: false,
    });
  });

  it("con canje muestra el producto", async () => {
    orderRepo.findOrderDetail.mockResolvedValue({
      ...closed,
      creditNoteType: "PRODUCT_EXCHANGE",
      creditNoteProduct: "Laptop HP 15 equivalente",
      creditNoteAmount: null,
    });
    const result = await getOrderDetail(general, "o1");
    if (result.status !== "ok") throw new Error("se esperaba ok");
    expect(result.order.staShipment?.creditNote).toEqual({
      type: "Canje por producto equivalente",
      product: "Laptop HP 15 equivalente",
      amountCents: null,
    });
  });
});

describe("getOrderDetail: cotización de la marca (HU-28)", () => {
  const quoted = {
    ...storedOrder,
    type: "WARRANTY",
    status: "ESPERANDO_APROB_STA",
    technicianId: "t1",
    staName: "Servitec Lima",
    staSentAt: new Date("2026-12-03T00:00:00Z"),
    staResolution: "EXTERNAL_QUOTE",
    staQuoteAmount: { toFixed: (digits: number) => (350).toFixed(digits) },
    staQuoteResponse: "PENDING",
    staQuoteRespondedAt: null,
    managementFeeOverride: {
      toFixed: (digits: number) => (70).toFixed(digits),
    },
  };

  it("muestra el monto y la respuesta pendiente; el aviso por WhatsApp es de los administradores", async () => {
    orderRepo.findOrderDetail.mockResolvedValue(quoted);
    const admin = await getOrderDetail(branchAdmin, "o1");
    if (admin.status !== "ok") throw new Error("se esperaba ok");
    expect(admin.order.staShipment).toMatchObject({
      state: null,
      resolution: "Cotización externa",
      returnedOn: null,
      quote: { amountCents: 35000, response: "PENDING", respondedAt: null },
      managementFeeCents: 7000,
      suggestedManagementFeeCents: null,
    });
    expect(admin.order.permissions.showStaQuoteNotice).toBe(true);
    expect(admin.order.permissions.canStaQuoteNotice).toBe(true);
    expect(admin.order.permissions.showStaReturn).toBe(false);

    const demoView = await getOrderDetail(demo, "o1");
    if (demoView.status !== "ok") throw new Error("se esperaba ok");
    expect(demoView.order.permissions.showStaQuoteNotice).toBe(true);
    expect(demoView.order.permissions.canStaQuoteNotice).toBe(false);

    const tech = await getOrderDetail(technician, "o1");
    if (tech.status !== "ok") throw new Error("se esperaba ok");
    expect(tech.order.permissions.showStaQuoteNotice).toBe(false);
  });

  it("ya respondida no ofrece el aviso", async () => {
    const respondedAt = new Date("2026-12-06T15:00:00Z");
    orderRepo.findOrderDetail.mockResolvedValue({
      ...quoted,
      status: "LISTO_ENTREGA_GARANTIA",
      staQuoteResponse: "APPROVED",
      staQuoteRespondedAt: respondedAt,
    });
    const result = await getOrderDetail(general, "o1");
    if (result.status !== "ok") throw new Error("se esperaba ok");
    expect(result.order.staShipment?.quote).toEqual({
      amountCents: 35000,
      response: "APPROVED",
      respondedAt,
    });
    expect(result.order.permissions.showStaQuoteNotice).toBe(false);
  });
});

describe("transferOrder (HU-24)", () => {
  const order = {
    id: "o1",
    number: "TRU-000001",
    status: "EN_DIAGNOSTICO",
    branchId: "b1",
    technicianId: "t1",
    technician: { name: "Luis Técnico" },
    branch: { name: "Trujillo Centro" },
  };
  const chimbote = { id: "b2", name: "Chimbote", isActive: true };
  const input = { toBranchId: "b2", reason: "Allí está el especialista." };

  beforeEach(() => {
    orderRepo.findOrderForUpdate.mockResolvedValue(order);
    branchRepo.findBranchById.mockResolvedValue(chimbote);
    orderRepo.transferOrder.mockResolvedValue("ok");
  });

  it("pasa la orden a la sucursal de destino y lo registra con origen, destino y motivo (criterios 2 a 4)", async () => {
    await expect(transferOrder(branchAdmin, "o1", input)).resolves.toEqual({
      ok: true,
      data: { branchName: "Chimbote", stillVisible: false },
    });
    expect(orderRepo.transferOrder).toHaveBeenCalledWith({
      orderId: "o1",
      actorId: "recepcion",
      expected: {
        branchId: "b1",
        status: "EN_DIAGNOSTICO",
        technicianId: "t1",
      },
      toBranchId: "b2",
      detail: [
        "De Trujillo Centro a Chimbote.",
        "Se quitó la asignación de Luis Técnico.",
        "Motivo: Allí está el especialista.",
      ].join("\n"),
    });
  });

  it("sin técnico asignado, el historial no menciona la asignación", async () => {
    orderRepo.findOrderForUpdate.mockResolvedValue({
      ...order,
      technicianId: null,
      technician: null,
    });
    await transferOrder(general, "o1", input);
    expect(orderRepo.transferOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        detail:
          "De Trujillo Centro a Chimbote.\nMotivo: Allí está el especialista.",
      }),
    );
  });

  it("el administrador general sigue viendo la orden transferida", async () => {
    const result = await transferOrder(general, "o1", input);
    expect(result).toEqual({
      ok: true,
      data: { branchName: "Chimbote", stillVisible: true },
    });
  });

  it("el administrador de otra sucursal no puede transferirla", async () => {
    await expect(
      transferOrder({ ...branchAdmin, branchId: "b9" }, "o1", input),
    ).resolves.toEqual({ ok: false, error: FORBIDDEN });
    expect(orderRepo.transferOrder).not.toHaveBeenCalled();
  });

  it("la cuenta demo es de solo lectura", async () => {
    await expect(transferOrder(demo, "o1", input)).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    expect(orderRepo.transferOrder).not.toHaveBeenCalled();
  });

  it("el técnico no puede transferir", async () => {
    await expect(transferOrder(technician, "o1", input)).resolves.toEqual({
      ok: false,
      error: FORBIDDEN,
    });
  });

  it.each(["ENTREGADO", "CERRADO_NOTA_CREDITO"])(
    "no transfiere una orden en %s",
    async (status) => {
      orderRepo.findOrderForUpdate.mockResolvedValue({ ...order, status });
      await expect(transferOrder(general, "o1", input)).resolves.toEqual({
        ok: false,
        error: TRANSFER_ON_FINISHED_ORDER,
      });
      expect(orderRepo.transferOrder).not.toHaveBeenCalled();
    },
  );

  it("no transfiere a la misma sucursal", async () => {
    await expect(
      transferOrder(general, "o1", { ...input, toBranchId: "b1" }),
    ).resolves.toEqual({
      ok: false,
      error: TRANSFER_SAME_BRANCH,
      fieldErrors: { toBranchId: TRANSFER_SAME_BRANCH },
    });
  });

  it("no transfiere a una sucursal desactivada o inexistente", async () => {
    branchRepo.findBranchById.mockResolvedValue({
      ...chimbote,
      isActive: false,
    });
    await expect(transferOrder(general, "o1", input)).resolves.toMatchObject({
      ok: false,
      error: TRANSFER_BRANCH_INACTIVE,
    });
    branchRepo.findBranchById.mockResolvedValue(null);
    await expect(transferOrder(general, "o1", input)).resolves.toMatchObject({
      ok: false,
      error: TRANSFER_BRANCH_INACTIVE,
    });
    expect(orderRepo.transferOrder).not.toHaveBeenCalled();
  });

  it("si la desactivan mientras tanto o la orden cambió, avisa", async () => {
    orderRepo.transferOrder.mockResolvedValue("branch_inactive");
    await expect(transferOrder(general, "o1", input)).resolves.toMatchObject({
      ok: false,
      error: TRANSFER_BRANCH_INACTIVE,
    });
    orderRepo.transferOrder.mockResolvedValue("changed");
    await expect(transferOrder(general, "o1", input)).resolves.toEqual({
      ok: false,
      error: ORDER_CHANGED,
    });
  });
});

describe("listTransferDestinations (HU-24, criterio 1)", () => {
  beforeEach(() => {
    branchRepo.listBranchOptions.mockResolvedValue([
      { id: "b1", name: "Trujillo Centro", isActive: true },
      { id: "b2", name: "Chimbote", isActive: true },
      { id: "b3", name: "Piura", isActive: false },
    ]);
  });

  it("solo sucursales activas distintas de la actual", async () => {
    await expect(listTransferDestinations(branchAdmin, "b1")).resolves.toEqual([
      { id: "b2", name: "Chimbote" },
    ]);
  });

  it("demo las ve (botón deshabilitado); el técnico y otra sucursal no", async () => {
    await expect(listTransferDestinations(demo, "b1")).resolves.toHaveLength(1);
    await expect(
      listTransferDestinations(technician, "b1"),
    ).resolves.toBeNull();
    await expect(
      listTransferDestinations({ ...branchAdmin, branchId: "b9" }, "b1"),
    ).resolves.toBeNull();
  });
});

describe("reingreso por garantía de servicio (HU-30)", () => {
  // Entregada el 06/10/2026 a las 23:30 en Lima (ya 07/10 en UTC).
  const deliveredAt = new Date("2026-10-07T04:30:00Z");
  const original = {
    id: "orig",
    number: "CHI-000045",
    status: "ENTREGADO",
    deliveredAt,
    branch: { name: "Chimbote" },
    equipmentTypeId: "laptop",
    equipmentType: { name: "Laptop" },
    brand: "HP",
    model: "Pavilion 15",
    serialNumber: "5CD3141XYZ",
    reportedFault: "No carga la batería.",
    customer: {
      documentType: "DNI",
      documentNumber: "70451238",
      name: "Carla Mendoza Ríos",
      whatsapp: "987654321",
      email: null,
    },
    // El último paso a "Listo para entrega" fue "Trabajo terminado".
    events: [{ fromStatus: "EN_REPARACION" }],
    reentries: [],
  };
  const reentryInput = {
    branchId: "b2",
    reportedFault: "Volvió a no cargar la batería.",
    accessories: ["CHARGER" as const],
    accessoriesOther: null,
    physicalConditions: [],
    physicalNotes: null,
  };
  // 60 días después de la entrega (05/12 en Lima): todavía cubierto.
  const lastCoveredDay = new Date("2026-12-05T15:00:00Z");
  // 00:00 del 06/12 en Lima (05:00 UTC): día 61, ya vencido.
  const firstExpiredDay = new Date("2026-12-06T05:00:00Z");

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(lastCoveredDay);
    orderRepo.findReentryCandidates.mockResolvedValue([original]);
    orderRepo.findReentrySource.mockResolvedValue(original);
    orderRepo.createReentryOrder.mockResolvedValue({
      ok: true,
      id: "o9",
      number: "TRU-000009",
    });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  describe("searchReentryCandidates", () => {
    it("busca entregadas de cualquier sucursal por número y muestra si está en plazo", async () => {
      const result = await searchReentryCandidates(branchAdmin, {
        kind: "number",
        number: "CHI-000045",
      });
      expect(orderRepo.findReentryCandidates).toHaveBeenCalledWith(
        { number: "CHI-000045" },
        ["ENTREGADO", "CERRADO_NOTA_CREDITO"],
        10,
      );
      expect(result).toEqual({
        ok: true,
        data: [
          {
            id: "orig",
            number: "CHI-000045",
            branchName: "Chimbote",
            equipment: "Laptop HP Pavilion 15",
            customerName: "Carla Mendoza Ríos",
            deliveredOn: "06/10/2026",
            eligibility: {
              kind: "WITHIN",
              expiresOn: "05/12/2026",
              daysSinceDelivery: 60,
            },
            source: {
              customer: {
                documentType: "DNI",
                documentNumber: "70451238",
                name: "Carla Mendoza Ríos",
                whatsapp: "987654321",
              },
              serialNumber: "5CD3141XYZ",
              reportedFault: "No carga la batería.",
            },
          },
        ],
      });
    });

    it("al día 61 en Lima ya está fuera del plazo, pero se puede registrar como orden normal (criterio 3)", async () => {
      vi.setSystemTime(firstExpiredDay);
      const result = await searchReentryCandidates(branchAdmin, {
        kind: "document",
        documentNumber: "70451238",
      });
      expect(orderRepo.findReentryCandidates).toHaveBeenCalledWith(
        { documentNumber: "70451238" },
        expect.any(Array),
        10,
      );
      if (!result.ok) throw new Error("se esperaba ok");
      expect(result.data[0].eligibility).toEqual({
        kind: "EXPIRED",
        expiredOn: "05/12/2026",
      });
      expect(result.data[0].source).not.toBeNull();
    });

    it.each([
      ["sin solución", "EN_DIAGNOSTICO"],
      ["cotización rechazada", "ESPERANDO_APROBACION"],
    ])(
      "una orden entregada %s no tiene garantía de servicio",
      async (_case, fromStatus) => {
        orderRepo.findReentryCandidates.mockResolvedValue([
          { ...original, events: [{ fromStatus }] },
        ]);
        const result = await searchReentryCandidates(general, {
          kind: "number",
          number: "CHI-000045",
        });
        if (!result.ok) throw new Error("se esperaba ok");
        expect(result.data[0]).toMatchObject({
          eligibility: { kind: "NOT_REPAIRED" },
          source: null,
        });
      },
    );

    it("una garantía reparada por la marca (sin paso a Listo para entrega) no califica", async () => {
      orderRepo.findReentryCandidates.mockResolvedValue([
        { ...original, events: [] },
      ]);
      const result = await searchReentryCandidates(general, {
        kind: "number",
        number: "CHI-000045",
      });
      if (!result.ok) throw new Error("se esperaba ok");
      expect(result.data[0].eligibility).toEqual({ kind: "NOT_REPAIRED" });
    });

    it("un reingreso que se solucionó también da garantía de servicio", async () => {
      orderRepo.findReentryCandidates.mockResolvedValue([
        { ...original, events: [{ fromStatus: "REINGRESO_GARANTIA_SERV" }] },
      ]);
      const result = await searchReentryCandidates(general, {
        kind: "number",
        number: "CHI-000045",
      });
      if (!result.ok) throw new Error("se esperaba ok");
      expect(result.data[0].eligibility.kind).toBe("WITHIN");
    });

    it("con un reingreso en curso no se puede elegir", async () => {
      orderRepo.findReentryCandidates.mockResolvedValue([
        { ...original, reentries: [{ number: "TRU-000008" }] },
      ]);
      const result = await searchReentryCandidates(general, {
        kind: "number",
        number: "CHI-000045",
      });
      if (!result.ok) throw new Error("se esperaba ok");
      expect(result.data[0]).toMatchObject({
        eligibility: { kind: "IN_PROGRESS", reentryNumber: "TRU-000008" },
        source: null,
      });
    });

    it("sin resultados avisa; demo y técnico no buscan", async () => {
      orderRepo.findReentryCandidates.mockResolvedValue([]);
      const search = { kind: "number", number: "CHI-000099" } as const;
      await expect(searchReentryCandidates(general, search)).resolves.toEqual({
        ok: false,
        error: REENTRY_NOT_FOUND,
      });
      await expect(searchReentryCandidates(demo, search)).resolves.toEqual({
        ok: false,
        error: DEMO_READ_ONLY,
      });
      await expect(
        searchReentryCandidates(technician, search),
      ).resolves.toEqual({ ok: false, error: FORBIDDEN });
    });
  });

  describe("createReentryOrder", () => {
    it("dentro del plazo: REINGRESO_GARANTIA_SERV vinculado, en la sucursal de quien registra, con cliente y equipo de la original (criterios 1 y 2)", async () => {
      await expect(
        createReentryOrder(branchAdmin, "orig", reentryInput, []),
      ).resolves.toEqual({
        ok: true,
        data: { id: "o9", number: "TRU-000009", withinWarranty: true },
      });
      expect(orderRepo.createReentryOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          // El ADMIN_SUCURSAL registra en la suya, aunque el navegador envíe otra.
          branchId: "b1",
          createdById: "recepcion",
          type: "SERVICE",
          status: "REINGRESO_GARANTIA_SERV",
          customer: original.customer,
          equipmentTypeId: "laptop",
          brand: "HP",
          model: "Pavilion 15",
          serialNumber: "5CD3141XYZ",
          reportedFault: "Volvió a no cargar la batería.",
          accessories: ["CHARGER"],
          warranty: null,
          statusChange: null,
        }),
        {
          originalOrderId: "orig",
          note: "Reingreso por garantía de servicio de CHI-000045 (entregada el 06/10/2026, hace 60 días).",
        },
        ["ENTREGADO", "CERRADO_NOTA_CREDITO"],
      );
    });

    it("fuera del plazo: orden normal en INGRESADO, sin vínculo (criterio 3)", async () => {
      vi.setSystemTime(firstExpiredDay);
      await expect(
        createReentryOrder(general, "orig", reentryInput, []),
      ).resolves.toEqual({
        ok: true,
        data: { id: "o9", number: "TRU-000009", withinWarranty: false },
      });
      expect(orderRepo.createReentryOrder).toHaveBeenCalledWith(
        expect.objectContaining({ branchId: "b2", status: "INGRESADO" }),
        {
          originalOrderId: null,
          note: "Fuera del plazo de garantía de servicio de CHI-000045 (entregada el 06/10/2026; venció el 05/12/2026): se registra como orden normal.",
        },
        expect.any(Array),
      );
    });

    it("rechaza originales no entregadas, sin reparación o con reingreso en curso", async () => {
      orderRepo.findReentrySource.mockResolvedValue({
        ...original,
        status: "LISTO_PARA_ENTREGA",
      });
      await expect(
        createReentryOrder(general, "orig", reentryInput, []),
      ).resolves.toEqual({ ok: false, error: REENTRY_NOT_DELIVERED });

      orderRepo.findReentrySource.mockResolvedValue({
        ...original,
        events: [{ fromStatus: "EN_DIAGNOSTICO" }],
      });
      await expect(
        createReentryOrder(general, "orig", reentryInput, []),
      ).resolves.toEqual({ ok: false, error: REENTRY_NOT_REPAIRED });

      orderRepo.findReentrySource.mockResolvedValue({
        ...original,
        reentries: [{ number: "TRU-000008" }],
      });
      await expect(
        createReentryOrder(general, "orig", reentryInput, []),
      ).resolves.toEqual({
        ok: false,
        error: "Esta orden ya tiene un reingreso en curso: TRU-000008.",
      });
      expect(orderRepo.createReentryOrder).not.toHaveBeenCalled();
    });

    it("si otro reingreso se registró a la vez, borra las fotos subidas y avisa", async () => {
      orderRepo.createReentryOrder.mockResolvedValue({
        ok: false,
        reason: "in_progress",
        number: "TRU-000010",
      });
      await expect(
        createReentryOrder(general, "orig", reentryInput, [JPEG]),
      ).resolves.toEqual({
        ok: false,
        error: "Esta orden ya tiene un reingreso en curso: TRU-000010.",
      });
      expect(media.deleteImage).toHaveBeenCalledWith("cym/evidence/1");
    });

    it("demo y técnico no pueden; la original debe existir", async () => {
      await expect(
        createReentryOrder(demo, "orig", reentryInput, []),
      ).resolves.toEqual({ ok: false, error: DEMO_READ_ONLY });
      await expect(
        createReentryOrder(technician, "orig", reentryInput, []),
      ).resolves.toEqual({ ok: false, error: FORBIDDEN });
      orderRepo.findReentrySource.mockResolvedValue(null);
      await expect(
        createReentryOrder(general, "x", reentryInput, []),
      ).resolves.toMatchObject({ ok: false });
      expect(orderRepo.createReentryOrder).not.toHaveBeenCalled();
    });
  });

  describe("getOrderDetail con reingresos", () => {
    it("el reingreso muestra la original y la prioridad; un ADMIN_SUCURSAL no abre la de otra sucursal", async () => {
      orderRepo.findOrderDetail.mockResolvedValue({
        ...storedOrder,
        status: "REINGRESO_GARANTIA_SERV",
        isPriority: true,
        originalOrder: { id: "orig", number: "CHI-000045", branchId: "b2" },
      });
      const branchView = await getOrderDetail(branchAdmin, "o1");
      if (branchView.status !== "ok") throw new Error("se esperaba ok");
      expect(branchView.order.isPriority).toBe(true);
      expect(branchView.order.reentryOf).toEqual({
        id: "orig",
        number: "CHI-000045",
        canOpen: false,
      });

      const generalView = await getOrderDetail(general, "o1");
      if (generalView.status !== "ok") throw new Error("se esperaba ok");
      expect(generalView.order.reentryOf?.canOpen).toBe(true);
    });

    it("la original lista sus reingresos; entregado ya no es prioridad", async () => {
      orderRepo.findOrderDetail.mockResolvedValue({
        ...storedOrder,
        status: "ENTREGADO",
        isPriority: true,
        reentries: [{ id: "o9", number: "TRU-000009", branchId: "b1" }],
      });
      const result = await getOrderDetail(branchAdmin, "o1");
      if (result.status !== "ok") throw new Error("se esperaba ok");
      expect(result.order.isPriority).toBe(false);
      expect(result.order.reentries).toEqual([
        { id: "o9", number: "TRU-000009", canOpen: true },
      ]);
    });
  });
});
