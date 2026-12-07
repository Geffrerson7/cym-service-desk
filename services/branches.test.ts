import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@/services/auth";
import { DEMO_READ_ONLY, FORBIDDEN } from "@/services/authorization";

const repo = vi.hoisted(() => ({
  listBranchesWithStaffCount: vi.fn(),
  countBranches: vi.fn(),
  findBranchById: vi.fn(),
  findBranchIdByPrefix: vi.fn(),
  countBranchOrders: vi.fn(),
  createBranch: vi.fn(),
  updateBranch: vi.fn(),
  setBranchActive: vi.fn(),
}));
vi.mock("@/repositories/branch-repository", () => repo);

const { createBranch, listBranches, setBranchActive, updateBranch } =
  await import("@/services/branches");

const admin: SessionUser = {
  id: "admin",
  name: "Dueño",
  email: "duenio@cym.pe",
  role: "ADMIN_GENERAL",
  branchId: null,
  branchName: null,
  avatarUrl: null,
};
const demo: SessionUser = { ...admin, id: "demo", role: "DEMO" };
const branchAdmin: SessionUser = {
  ...admin,
  id: "sucursal",
  role: "ADMIN_SUCURSAL",
  branchId: "b1",
};

const input = {
  name: "Trujillo Centro",
  prefix: "TRU",
  address: "Jr. Pizarro 123",
  whatsapp: "987654321",
  openingSchedule: [
    { day: 1, opens: "09:00", closes: "18:00" },
    { day: 6, opens: "09:00", closes: "13:00" },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  repo.findBranchIdByPrefix.mockResolvedValue(null);
  repo.createBranch.mockResolvedValue({ id: "b9" });
  repo.updateBranch.mockResolvedValue({ id: "b1" });
  repo.findBranchById.mockResolvedValue({ id: "b1", ...input, isActive: true });
  repo.countBranchOrders.mockResolvedValue(0);
});

describe("createBranch (HU-02)", () => {
  it("el administrador general crea la sucursal", async () => {
    await expect(createBranch(admin, input)).resolves.toEqual({
      ok: true,
      data: { id: "b9" },
    });
    expect(repo.createBranch).toHaveBeenCalledWith(input);
  });

  it("no permite un prefijo que ya usa otra sucursal", async () => {
    repo.findBranchIdByPrefix.mockResolvedValue({ id: "otra" });
    const result = await createBranch(admin, input);
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { prefix: "Ya existe una sucursal con el prefijo TRU." },
    });
    expect(repo.createBranch).not.toHaveBeenCalled();
  });

  it("si dos administradores usan el mismo prefijo a la vez, gana la base (único)", async () => {
    repo.createBranch.mockResolvedValue(null); // violación de unicidad
    await expect(createBranch(admin, input)).resolves.toMatchObject({
      ok: false,
      fieldErrors: { prefix: "Ya existe una sucursal con el prefijo TRU." },
    });
  });

  it("la cuenta demo es de solo lectura", async () => {
    await expect(createBranch(demo, input)).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    expect(repo.createBranch).not.toHaveBeenCalled();
  });

  it("el administrador de sucursal no puede crear sucursales", async () => {
    await expect(createBranch(branchAdmin, input)).resolves.toEqual({
      ok: false,
      error: FORBIDDEN,
    });
  });
});

describe("updateBranch (HU-02)", () => {
  it("edita los datos de la sucursal", async () => {
    const changes = { ...input, address: "Av. España 456" };
    await expect(updateBranch(admin, "b1", changes)).resolves.toEqual({
      ok: true,
      data: { id: "b1" },
    });
    expect(repo.updateBranch).toHaveBeenCalledWith("b1", changes);
  });

  it("no cambia el prefijo si la sucursal ya tiene órdenes", async () => {
    repo.countBranchOrders.mockResolvedValue(3);
    const result = await updateBranch(admin, "b1", { ...input, prefix: "TRJ" });
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { prefix: expect.any(String) },
    });
    expect(repo.updateBranch).not.toHaveBeenCalled();
  });

  it("sí cambia el prefijo si la sucursal no tiene órdenes y el nuevo está libre", async () => {
    await expect(
      updateBranch(admin, "b1", { ...input, prefix: "TRJ" }),
    ).resolves.toMatchObject({ ok: true });
  });

  it("no usa un prefijo de otra sucursal", async () => {
    repo.findBranchIdByPrefix.mockResolvedValue({ id: "otra" });
    await expect(
      updateBranch(admin, "b1", { ...input, prefix: "CHI" }),
    ).resolves.toMatchObject({
      ok: false,
      fieldErrors: { prefix: expect.any(String) },
    });
  });

  it("responde con un mensaje claro si la sucursal no existe", async () => {
    repo.findBranchById.mockResolvedValue(null);
    await expect(updateBranch(admin, "x", input)).resolves.toEqual({
      ok: false,
      error: "La sucursal no existe.",
    });
  });
});

describe("setBranchActive (HU-02, criterio 4)", () => {
  it("desactiva y reactiva una sucursal", async () => {
    await expect(setBranchActive(admin, "b1", false)).resolves.toEqual({
      ok: true,
      data: null,
    });
    expect(repo.setBranchActive).toHaveBeenCalledWith("b1", false);
  });

  it("la cuenta demo no puede desactivar", async () => {
    await expect(setBranchActive(demo, "b1", false)).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    expect(repo.setBranchActive).not.toHaveBeenCalled();
  });
});

describe("listBranches", () => {
  it("el técnico y el administrador de sucursal no ven el listado", async () => {
    await expect(listBranches(branchAdmin, 1)).resolves.toBeNull();
    expect(repo.listBranchesWithStaffCount).not.toHaveBeenCalled();
  });

  it("la cuenta demo sí lo ve (solo lectura)", async () => {
    repo.countBranches.mockResolvedValue(0);
    repo.listBranchesWithStaffCount.mockResolvedValue([]);
    await expect(listBranches(demo, 1)).resolves.toMatchObject({ items: [] });
  });

  it("pagina de 10 en 10 y ajusta una página inexistente a la última", async () => {
    repo.countBranches.mockResolvedValue(23);
    repo.listBranchesWithStaffCount.mockResolvedValue([]);
    const result = await listBranches(admin, 99);
    expect(repo.listBranchesWithStaffCount).toHaveBeenCalledWith({
      skip: 20,
      take: 10,
    });
    expect(result?.pagination).toMatchObject({ page: 3, totalPages: 3 });
  });
  it("filtra por nombre al contar y al listar", async () => {
    repo.countBranches.mockResolvedValue(1);
    repo.listBranchesWithStaffCount.mockResolvedValue([]);
    await listBranches(admin, 1, "centro");
    expect(repo.countBranches).toHaveBeenCalledWith("centro");
    expect(repo.listBranchesWithStaffCount).toHaveBeenCalledWith({
      skip: 0,
      take: 10,
      query: "centro",
    });
  });
});
