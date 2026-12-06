import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@/services/auth";

const customerRepo = vi.hoisted(() => ({
  countCustomers: vi.fn(),
  listCustomers: vi.fn(),
}));
vi.mock("@/repositories/customer-repository", () => customerRepo);

const { listCustomers } = await import("@/services/customers");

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
