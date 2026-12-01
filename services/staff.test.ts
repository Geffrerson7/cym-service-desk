import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@/services/auth";
import { DEMO_READ_ONLY, FORBIDDEN } from "@/services/authorization";

const staffRepo = vi.hoisted(() => ({
  listStaff: vi.fn(),
  countStaff: vi.fn(),
  findStaffMember: vi.fn(),
  findActiveOrderNumbersForTechnician: vi.fn(),
  createStaffAccount: vi.fn(),
  updateStaffBranch: vi.fn(),
  setStaffActive: vi.fn(),
}));
const branchRepo = vi.hoisted(() => ({
  findBranchById: vi.fn(),
  listBranchOptions: vi.fn(),
}));
const hash = vi.hoisted(() => vi.fn(async (pw: string) => `hash(${pw})`));

vi.mock("@/repositories/staff-repository", () => staffRepo);
vi.mock("@/repositories/branch-repository", () => branchRepo);
vi.mock("@/lib/auth", () => ({
  auth: { $context: Promise.resolve({ password: { hash } }) },
}));

const {
  REASSIGN_ACTIVE_ORDERS,
  changeStaffBranch,
  createStaffAccount,
  listStaff,
  setStaffActive,
} = await import("@/services/staff");

const admin: SessionUser = {
  id: "admin",
  name: "Dueño",
  email: "duenio@cym.pe",
  role: "ADMIN_GENERAL",
  branchId: null,
  branchName: null,
  avatarUrl: null,
};
const demo: SessionUser = { ...admin, role: "DEMO" };
const branchAdmin: SessionUser = { ...admin, role: "ADMIN_SUCURSAL" };

const technician = {
  id: "t1",
  name: "Luis Técnico",
  email: "luis@cym.pe",
  role: "TECNICO",
  isActive: true,
  branchId: "b1",
  branch: { name: "Trujillo Centro" },
};

const newAccount = {
  name: "Ana Recepción",
  email: "ana@cym.pe",
  password: "clave-segura-1",
  role: "ADMIN_SUCURSAL" as const,
  branchId: "b1",
};

beforeEach(() => {
  vi.clearAllMocks();
  branchRepo.findBranchById.mockResolvedValue({ id: "b2", isActive: true });
  staffRepo.findStaffMember.mockResolvedValue(technician);
  staffRepo.findActiveOrderNumbersForTechnician.mockResolvedValue([]);
  staffRepo.createStaffAccount.mockResolvedValue({ id: "nuevo" });
});

describe("createStaffAccount (HU-03, criterios 1 y 2)", () => {
  it("crea la cuenta con la contraseña cifrada por Better Auth", async () => {
    await expect(createStaffAccount(admin, newAccount)).resolves.toEqual({
      ok: true,
      data: { id: "nuevo" },
    });
    expect(hash).toHaveBeenCalledWith("clave-segura-1");
    expect(staffRepo.createStaffAccount).toHaveBeenCalledWith({
      name: "Ana Recepción",
      email: "ana@cym.pe",
      role: "ADMIN_SUCURSAL",
      branchId: "b1",
      passwordHash: "hash(clave-segura-1)",
    });
  });

  it("no permite un correo ya registrado", async () => {
    staffRepo.createStaffAccount.mockResolvedValue(null); // restricción única
    await expect(createStaffAccount(admin, newAccount)).resolves.toMatchObject({
      ok: false,
      fieldErrors: { email: "Ya existe una cuenta con este correo." },
    });
  });

  it("solo asigna sucursales activas", async () => {
    branchRepo.findBranchById.mockResolvedValue({ id: "b1", isActive: false });
    await expect(createStaffAccount(admin, newAccount)).resolves.toMatchObject({
      ok: false,
      fieldErrors: { branchId: expect.any(String) },
    });
    expect(staffRepo.createStaffAccount).not.toHaveBeenCalled();
  });

  it("solo el administrador general crea cuentas", async () => {
    await expect(createStaffAccount(demo, newAccount)).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    await expect(createStaffAccount(branchAdmin, newAccount)).resolves.toEqual({
      ok: false,
      error: FORBIDDEN,
    });
    expect(staffRepo.createStaffAccount).not.toHaveBeenCalled();
  });
});

describe("changeStaffBranch (HU-03, criterio 4)", () => {
  it("cambia de sucursal a un técnico sin órdenes activas", async () => {
    await expect(changeStaffBranch(admin, "t1", "b2")).resolves.toEqual({
      ok: true,
      data: null,
    });
    expect(staffRepo.updateStaffBranch).toHaveBeenCalledWith("t1", "b2");
  });

  it("no cambia a un técnico con órdenes activas y lista esas órdenes", async () => {
    staffRepo.findActiveOrderNumbersForTechnician.mockResolvedValue([
      "TRU-000004",
      "TRU-000009",
    ]);
    await expect(changeStaffBranch(admin, "t1", "b2")).resolves.toEqual({
      ok: false,
      error: `${REASSIGN_ACTIVE_ORDERS}: TRU-000004, TRU-000009.`,
    });
    expect(staffRepo.updateStaffBranch).not.toHaveBeenCalled();
  });

  it("un administrador de sucursal sí se puede cambiar aunque su sucursal tenga órdenes", async () => {
    staffRepo.findStaffMember.mockResolvedValue({
      ...technician,
      role: "ADMIN_SUCURSAL",
    });
    await expect(changeStaffBranch(admin, "t1", "b2")).resolves.toMatchObject({
      ok: true,
    });
    expect(
      staffRepo.findActiveOrderNumbersForTechnician,
    ).not.toHaveBeenCalled();
  });

  it("no mueve a una sucursal desactivada ni a la misma sucursal", async () => {
    branchRepo.findBranchById.mockResolvedValue({ id: "b2", isActive: false });
    await expect(changeStaffBranch(admin, "t1", "b2")).resolves.toMatchObject({
      ok: false,
    });
    branchRepo.findBranchById.mockResolvedValue({ id: "b1", isActive: true });
    await expect(changeStaffBranch(admin, "t1", "b1")).resolves.toMatchObject({
      ok: false,
    });
    expect(staffRepo.updateStaffBranch).not.toHaveBeenCalled();
  });

  it("no gestiona cuentas que no son del personal de sucursal", async () => {
    staffRepo.findStaffMember.mockResolvedValue({
      ...technician,
      role: "ADMIN_GENERAL",
    });
    await expect(changeStaffBranch(admin, "t1", "b2")).resolves.toMatchObject({
      ok: false,
    });
  });
});

describe("setStaffActive (HU-03, criterio 5)", () => {
  it("desactiva una cuenta (el repositorio revoca sus sesiones)", async () => {
    await expect(setStaffActive(admin, "t1", false)).resolves.toEqual({
      ok: true,
      data: null,
    });
    expect(staffRepo.setStaffActive).toHaveBeenCalledWith("t1", false);
  });

  it("no desactiva a un técnico con órdenes activas", async () => {
    staffRepo.findActiveOrderNumbersForTechnician.mockResolvedValue([
      "TRU-000004",
    ]);
    await expect(setStaffActive(admin, "t1", false)).resolves.toEqual({
      ok: false,
      error: `${REASSIGN_ACTIVE_ORDERS}: TRU-000004.`,
    });
    expect(staffRepo.setStaffActive).not.toHaveBeenCalled();
  });

  it("reactivar no revisa órdenes activas", async () => {
    staffRepo.findStaffMember.mockResolvedValue({
      ...technician,
      isActive: false,
    });
    staffRepo.findActiveOrderNumbersForTechnician.mockResolvedValue([
      "TRU-000004",
    ]);
    await expect(setStaffActive(admin, "t1", true)).resolves.toMatchObject({
      ok: true,
    });
  });

  it("la cuenta demo no puede desactivar", async () => {
    await expect(setStaffActive(demo, "t1", false)).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
  });
});

describe("listStaff (HU-03, criterio 3)", () => {
  it("pasa los filtros de sucursal y rol al repositorio", async () => {
    staffRepo.countStaff.mockResolvedValue(12);
    staffRepo.listStaff.mockResolvedValue([technician]);
    const result = await listStaff(
      admin,
      { branchId: "b1", role: "TECNICO" },
      2,
    );
    expect(staffRepo.countStaff).toHaveBeenCalledWith({
      branchId: "b1",
      role: "TECNICO",
    });
    expect(staffRepo.listStaff).toHaveBeenCalledWith(
      { branchId: "b1", role: "TECNICO" },
      { skip: 10, take: 10 },
    );
    expect(result?.pagination).toMatchObject({ page: 2, from: 11, to: 12 });
    expect(result?.items).toEqual([
      {
        id: "t1",
        name: "Luis Técnico",
        email: "luis@cym.pe",
        role: "TECNICO",
        isActive: true,
        branchId: "b1",
        branchName: "Trujillo Centro",
      },
    ]);
  });

  it("el administrador de sucursal no ve el listado", async () => {
    await expect(listStaff(branchAdmin, {}, 1)).resolves.toBeNull();
  });
});
