import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@/services/auth";

const staffRepo = vi.hoisted(() => ({
  countActiveTechnicians: vi.fn(),
  listTechnicianWorkload: vi.fn(),
  findTechnicianWithActiveCount: vi.fn(),
  listTechnicianActiveOrders: vi.fn(),
  countTechnicianActiveOrders: vi.fn(),
}));
vi.mock("@/repositories/staff-repository", () => staffRepo);

const { getTechnicianWorkload, listTechnicianOrders, listTechnicianWorkload } =
  await import("@/services/technicians");
const { FINAL_STATUS_LIST } = await import("@/services/order-state-machine");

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
  staffRepo.countActiveTechnicians.mockResolvedValue(1);
  staffRepo.listTechnicianWorkload.mockResolvedValue([
    {
      id: "t1",
      name: "Luis Técnico",
      branch: { name: "Trujillo Centro" },
      activeOrders: 3,
    },
  ]);
});

describe("listTechnicianWorkload (HU-11, criterios 1 y 4)", () => {
  it("el administrador de sucursal ve solo su sucursal, aunque filtre por otra", async () => {
    const result = await listTechnicianWorkload(
      branchAdmin,
      { branchId: "b2" },
      1,
    );
    expect(staffRepo.countActiveTechnicians).toHaveBeenCalledWith("b1");
    expect(staffRepo.listTechnicianWorkload).toHaveBeenCalledWith(
      "b1",
      FINAL_STATUS_LIST,
      { skip: 0, take: 10 },
    );
    expect(result?.items).toEqual([
      {
        id: "t1",
        name: "Luis Técnico",
        branchName: "Trujillo Centro",
        activeOrders: 3,
      },
    ]);
  });

  it("el administrador general (y demo) elige la sucursal o ve todas", async () => {
    await listTechnicianWorkload(general, { branchId: "b2" }, 1);
    expect(staffRepo.countActiveTechnicians).toHaveBeenLastCalledWith("b2");
    await listTechnicianWorkload(demo, {}, 1);
    expect(staffRepo.countActiveTechnicians).toHaveBeenLastCalledWith(
      undefined,
    );
  });

  it("el técnico no ve la pantalla", async () => {
    await expect(
      listTechnicianWorkload(technicianUser, {}, 1),
    ).resolves.toBeNull();
    expect(staffRepo.listTechnicianWorkload).not.toHaveBeenCalled();
  });
});

describe("getTechnicianWorkload (HU-11, criterio 2)", () => {
  const stored = {
    id: "t1",
    name: "Luis Técnico",
    role: "TECNICO",
    isActive: true,
    branchId: "b1",
    branch: { name: "Trujillo Centro" },
    activeOrders: 1,
  };
  const storedOrders = [
    {
      id: "o1",
      number: "TRU-000001",
      status: "EN_DIAGNOSTICO",
      receivedAt: new Date("2026-12-01T15:00:00Z"),
      isPriority: false,
      equipmentType: { name: "Laptop" },
      brand: "Lenovo",
      model: null,
    },
  ];

  beforeEach(() => {
    staffRepo.findTechnicianWithActiveCount.mockResolvedValue(stored);
    staffRepo.listTechnicianActiveOrders.mockResolvedValue(storedOrders);
  });

  it("muestra el técnico con el total de sus órdenes activas", async () => {
    await expect(getTechnicianWorkload(branchAdmin, "t1")).resolves.toEqual({
      status: "ok",
      technician: {
        id: "t1",
        name: "Luis Técnico",
        branchName: "Trujillo Centro",
        isActive: true,
        activeOrders: 1,
      },
    });
    expect(staffRepo.findTechnicianWithActiveCount).toHaveBeenCalledWith(
      "t1",
      FINAL_STATUS_LIST,
    );
  });

  it("lista sus órdenes activas con número, equipo y estado", async () => {
    staffRepo.countTechnicianActiveOrders.mockResolvedValue(1);
    const result = await listTechnicianOrders(branchAdmin, "t1", {}, 1);
    expect(result).toEqual({
      pagination: expect.objectContaining({ page: 1, total: 1 }),
      items: [
        {
          id: "o1",
          number: "TRU-000001",
          status: "EN_DIAGNOSTICO",
          receivedAt: new Date("2026-12-01T15:00:00Z"),
          isPriority: false,
          equipment: "Laptop · Lenovo",
        },
      ],
    });
  });

  it("pagina de 10 en 10 y una página inexistente muestra la última", async () => {
    staffRepo.countTechnicianActiveOrders.mockResolvedValue(23);
    const result = await listTechnicianOrders(branchAdmin, "t1", {}, 9);
    expect(staffRepo.listTechnicianActiveOrders).toHaveBeenCalledWith(
      "t1",
      FINAL_STATUS_LIST,
      { status: undefined, receivedFrom: undefined, receivedBefore: undefined },
      { skip: 20, take: 10 },
    );
    expect(result?.pagination).toMatchObject({
      page: 3,
      totalPages: 3,
      from: 21,
      to: 23,
    });
  });

  it("filtra por estado y por días de ingreso en Lima, ambos incluidos", async () => {
    staffRepo.countTechnicianActiveOrders.mockResolvedValue(1);
    await listTechnicianOrders(
      branchAdmin,
      "t1",
      { status: "EN_REPARACION", from: "2026-12-01", to: "2026-12-03" },
      1,
    );
    const query = {
      status: "EN_REPARACION",
      // 01/12 00:00 en Lima = 05:00 UTC; "hasta" el 03/12 incluye todo ese día.
      receivedFrom: new Date("2026-12-01T05:00:00Z"),
      receivedBefore: new Date("2026-12-04T05:00:00Z"),
    };
    expect(staffRepo.countTechnicianActiveOrders).toHaveBeenCalledWith(
      "t1",
      FINAL_STATUS_LIST,
      query,
    );
    expect(staffRepo.listTechnicianActiveOrders).toHaveBeenCalledWith(
      "t1",
      FINAL_STATUS_LIST,
      query,
      { skip: 0, take: 10 },
    );
  });

  it("sin acceso no consulta las órdenes", async () => {
    await expect(
      listTechnicianOrders({ ...branchAdmin, branchId: "b2" }, "t1", {}, 1),
    ).resolves.toBeNull();
    await expect(
      listTechnicianOrders(technicianUser, "t1", {}, 1),
    ).resolves.toBeNull();
    expect(staffRepo.listTechnicianActiveOrders).not.toHaveBeenCalled();
  });

  it("el administrador de otra sucursal no tiene acceso", async () => {
    await expect(
      getTechnicianWorkload({ ...branchAdmin, branchId: "b2" }, "t1"),
    ).resolves.toEqual({ status: "forbidden" });
  });

  it("el administrador general y demo ven técnicos de cualquier sucursal", async () => {
    for (const user of [general, demo]) {
      await expect(getTechnicianWorkload(user, "t1")).resolves.toMatchObject({
        status: "ok",
      });
    }
  });

  it("el técnico no ve esta pantalla", async () => {
    await expect(getTechnicianWorkload(technicianUser, "t1")).resolves.toEqual({
      status: "forbidden",
    });
  });

  it("una cuenta inexistente o que no es técnico: not_found", async () => {
    staffRepo.findTechnicianWithActiveCount.mockResolvedValue(null);
    await expect(getTechnicianWorkload(general, "x")).resolves.toEqual({
      status: "not_found",
    });
    staffRepo.findTechnicianWithActiveCount.mockResolvedValue({
      ...stored,
      role: "ADMIN_SUCURSAL",
    });
    await expect(getTechnicianWorkload(general, "t1")).resolves.toEqual({
      status: "not_found",
    });
  });
});
