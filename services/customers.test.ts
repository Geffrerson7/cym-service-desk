import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@/services/auth";

const customerRepo = vi.hoisted(() => ({
  countCustomers: vi.fn(),
  listCustomers: vi.fn(),
  findCustomerById: vi.fn(),
  countCustomerOrders: vi.fn(),
  listCustomerOrders: vi.fn(),
  updateCustomerContact: vi.fn(),
}));
vi.mock("@/repositories/customer-repository", () => customerRepo);

const {
  CUSTOMER_NOT_FOUND,
  getCustomerDetail,
  listCustomerOrders,
  listCustomers,
  updateCustomerContact,
} = await import("@/services/customers");
const { DEMO_READ_ONLY, FORBIDDEN } = await import("@/services/authorization");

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
const technicianUser: SessionUser = {
  ...branchAdmin,
  id: "t1",
  role: "TECNICO",
};

beforeEach(() => {
  vi.clearAllMocks();
  customerRepo.countCustomers.mockResolvedValue(1);
  customerRepo.listCustomers.mockResolvedValue([
    {
      id: "c1",
      name: "María Pérez",
      documentType: "DNI",
      documentNumber: "45678912",
      whatsapp: "987654321",
      _count: { orders: 3 },
    },
  ]);
});

describe("listCustomers (HU-21)", () => {
  it("devuelve nombre, documento, WhatsApp y cantidad de órdenes", async () => {
    const result = await listCustomers(branchAdmin, {}, 1);
    expect(result?.items).toEqual([
      {
        id: "c1",
        name: "María Pérez",
        documentType: "DNI",
        documentNumber: "45678912",
        whatsapp: "987654321",
        orderCount: 3,
      },
    ]);
    expect(result?.pagination.total).toBe(1);
  });

  it.each([general, branchAdmin, demo])(
    "$role ve a todos los clientes, sin filtrar por sucursal",
    async (user) => {
      await listCustomers(user, {}, 1);
      expect(customerRepo.countCustomers).toHaveBeenCalledWith(undefined);
      expect(customerRepo.listCustomers).toHaveBeenCalledWith(undefined, {
        skip: 0,
        take: 10,
      });
    },
  );

  it("el técnico no ve la sección ni consulta la base (criterio 4)", async () => {
    expect(await listCustomers(technicianUser, {}, 1)).toBeNull();
    expect(customerRepo.countCustomers).not.toHaveBeenCalled();
    expect(customerRepo.listCustomers).not.toHaveBeenCalled();
  });

  it("pasa la búsqueda interpretada al repositorio (criterio 2)", async () => {
    await listCustomers(branchAdmin, { query: "+51 987 654 321" }, 1);
    expect(customerRepo.listCustomers).toHaveBeenCalledWith(
      {
        text: "+51 987 654 321",
        digits: "51987654321",
        whatsappDigits: "987654321",
      },
      { skip: 0, take: 10 },
    );
  });

  it("sin coincidencias devuelve una lista vacía (criterio 3)", async () => {
    customerRepo.countCustomers.mockResolvedValue(0);
    customerRepo.listCustomers.mockResolvedValue([]);
    const result = await listCustomers(general, { query: "zzz" }, 1);
    expect(result?.items).toEqual([]);
    expect(result?.pagination.total).toBe(0);
  });

  it("una página inexistente muestra la última", async () => {
    customerRepo.countCustomers.mockResolvedValue(23);
    const result = await listCustomers(general, {}, 9);
    expect(result?.pagination.page).toBe(3);
    expect(customerRepo.listCustomers).toHaveBeenCalledWith(undefined, {
      skip: 20,
      take: 10,
    });
  });
});

const customerRow = {
  id: "c1",
  documentType: "DNI",
  documentNumber: "45678912",
  name: "María Pérez",
  whatsapp: "987654321",
  email: "maria@correo.pe",
};

function orderRow(id: string, branchId: string, technicianId: string | null) {
  return {
    id,
    number: `${branchId.toUpperCase()}-${id}`,
    status: "EN_DIAGNOSTICO",
    receivedAt: new Date("2026-12-01T15:00:00Z"),
    branchId,
    technicianId,
    brand: "Lenovo",
    model: null,
    branch: { name: branchId === "b1" ? "Trujillo Centro" : "Chimbote" },
    equipmentType: { name: "Laptop" },
  };
}

describe("getCustomerDetail (HU-22, criterio 1)", () => {
  it("devuelve nombre, documento, WhatsApp y correo", async () => {
    customerRepo.findCustomerById.mockResolvedValue(customerRow);
    expect(await getCustomerDetail(branchAdmin, "c1")).toEqual({
      status: "ok",
      customer: customerRow,
    });
  });

  it("un cliente inexistente es not_found", async () => {
    customerRepo.findCustomerById.mockResolvedValue(null);
    expect(await getCustomerDetail(general, "x")).toEqual({
      status: "not_found",
    });
  });

  it("el técnico no puede verlo y no se consulta la base", async () => {
    expect(await getCustomerDetail(technicianUser, "c1")).toEqual({
      status: "forbidden",
    });
    expect(customerRepo.findCustomerById).not.toHaveBeenCalled();
  });
});

describe("listCustomerOrders (HU-22, criterios 1 a 3)", () => {
  beforeEach(() => {
    customerRepo.countCustomerOrders.mockResolvedValue(2);
    customerRepo.listCustomerOrders.mockResolvedValue([
      orderRow("o2", "b2", null),
      orderRow("o1", "b1", "t1"),
    ]);
  });

  it("muestra número, sucursal, equipo, estado y fecha en el orden del repositorio", async () => {
    const result = await listCustomerOrders(general, "c1", 1);
    expect(customerRepo.listCustomerOrders).toHaveBeenCalledWith("c1", {
      skip: 0,
      take: 10,
    });
    expect(result?.items[0]).toEqual({
      number: "B2-o2",
      branchName: "Chimbote",
      equipment: "Laptop · Lenovo",
      status: "EN_DIAGNOSTICO",
      receivedAt: new Date("2026-12-01T15:00:00Z"),
      href: "/ordenes/o2",
    });
  });

  it("el administrador de sucursal abre solo las de su sucursal", async () => {
    const result = await listCustomerOrders(branchAdmin, "c1", 1);
    expect(result?.items.map((order) => order.href)).toEqual([
      null,
      "/ordenes/o1",
    ]);
  });

  it("el resumen de otra sucursal no incluye el id de la orden", async () => {
    const result = await listCustomerOrders(branchAdmin, "c1", 1);
    expect(result?.items[0]).not.toHaveProperty("id");
  });

  it.each([general, demo])("$role abre todas", async (user) => {
    const result = await listCustomerOrders(user, "c1", 1);
    expect(result?.items.every((order) => order.href !== null)).toBe(true);
  });

  it("el técnico no ve el historial", async () => {
    expect(await listCustomerOrders(technicianUser, "c1", 1)).toBeNull();
    expect(customerRepo.listCustomerOrders).not.toHaveBeenCalled();
  });

  it("una página inexistente muestra la última", async () => {
    customerRepo.countCustomerOrders.mockResolvedValue(12);
    const result = await listCustomerOrders(general, "c1", 5);
    expect(result?.pagination.page).toBe(2);
    expect(customerRepo.listCustomerOrders).toHaveBeenCalledWith("c1", {
      skip: 10,
      take: 10,
    });
  });
});

describe("updateCustomerContact (HU-23)", () => {
  const contact = { whatsapp: "912345678", email: null };

  it.each([general, branchAdmin])(
    "$role actualiza el WhatsApp y el correo",
    async (user) => {
      customerRepo.updateCustomerContact.mockResolvedValue(true);
      expect(await updateCustomerContact(user, "c1", contact)).toEqual({
        ok: true,
        data: null,
      });
      expect(customerRepo.updateCustomerContact).toHaveBeenCalledWith(
        "c1",
        contact,
      );
    },
  );

  it("la cuenta demo no puede editar y no se toca la base", async () => {
    expect(await updateCustomerContact(demo, "c1", contact)).toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    expect(customerRepo.updateCustomerContact).not.toHaveBeenCalled();
  });

  it("el técnico no puede editar", async () => {
    expect(await updateCustomerContact(technicianUser, "c1", contact)).toEqual({
      ok: false,
      error: FORBIDDEN,
    });
    expect(customerRepo.updateCustomerContact).not.toHaveBeenCalled();
  });

  it("un cliente inexistente devuelve un error en español", async () => {
    customerRepo.updateCustomerContact.mockResolvedValue(false);
    expect(await updateCustomerContact(general, "x", contact)).toEqual({
      ok: false,
      error: CUSTOMER_NOT_FOUND,
    });
  });
});
