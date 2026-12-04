import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@/services/auth";
import { DEMO_READ_ONLY, FORBIDDEN } from "@/services/authorization";

const userRepo = vi.hoisted(() => ({ updateUserProfile: vi.fn() }));
const changePassword = vi.hoisted(() => vi.fn());
class FakeApiError extends Error {}

vi.mock("@/repositories/user-repository", () => userRepo);
vi.mock("@/lib/auth", () => ({ auth: { api: { changePassword } } }));
vi.mock("better-auth/api", () => ({
  isAPIError: (error: unknown) => error instanceof FakeApiError,
}));

const {
  changeOwnPassword,
  updateOwnAccount,
  EMAIL_TAKEN,
  WRONG_CURRENT_PASSWORD,
} = await import("@/services/account");

const general: SessionUser = {
  id: "admin",
  name: "Dueño",
  email: "duenio@cym.pe",
  role: "ADMIN_GENERAL",
  branchId: null,
  branchName: null,
  avatarUrl: null,
};
const branchAdmin: SessionUser = {
  ...general,
  id: "recepcion",
  role: "ADMIN_SUCURSAL",
  branchId: "b1",
};
const demo: SessionUser = { ...general, id: "demo", role: "DEMO" };
const passwords = {
  currentPassword: "actual-123",
  newPassword: "nueva-12345",
  confirmPassword: "nueva-12345",
};
const requestHeaders = new Headers();

beforeEach(() => {
  vi.clearAllMocks();
  userRepo.updateUserProfile.mockResolvedValue({ id: "admin" });
  changePassword.mockResolvedValue({ token: "t", user: {} });
});

describe("updateOwnAccount (Configuración > Cuenta)", () => {
  it("el administrador general cambia su nombre y correo", async () => {
    const input = { name: "Dueño CYM", email: "dueno@cym.pe" };
    await expect(updateOwnAccount(general, input)).resolves.toEqual({
      ok: true,
      data: null,
    });
    expect(userRepo.updateUserProfile).toHaveBeenCalledWith("admin", input);
  });

  it("un correo usado por otra cuenta se rechaza en el campo", async () => {
    userRepo.updateUserProfile.mockResolvedValue(null);
    await expect(
      updateOwnAccount(general, { name: "Dueño", email: "luis@cym.pe" }),
    ).resolves.toEqual({
      ok: false,
      error: EMAIL_TAKEN,
      fieldErrors: { email: EMAIL_TAKEN },
    });
  });

  it("solo el administrador general; DEMO es de solo lectura", async () => {
    const input = { name: "X", email: "x@cym.pe" };
    await expect(updateOwnAccount(branchAdmin, input)).resolves.toEqual({
      ok: false,
      error: FORBIDDEN,
    });
    await expect(updateOwnAccount(demo, input)).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    expect(userRepo.updateUserProfile).not.toHaveBeenCalled();
  });
});

describe("changeOwnPassword", () => {
  it("cambia la contraseña con Better Auth y cierra las demás sesiones", async () => {
    await expect(
      changeOwnPassword(general, passwords, requestHeaders),
    ).resolves.toEqual({ ok: true, data: null });
    expect(changePassword).toHaveBeenCalledWith({
      body: {
        currentPassword: "actual-123",
        newPassword: "nueva-12345",
        revokeOtherSessions: true,
      },
      headers: requestHeaders,
    });
  });

  it("si la contraseña actual no coincide, lo indica en el campo", async () => {
    changePassword.mockRejectedValue(new FakeApiError("INVALID_PASSWORD"));
    await expect(
      changeOwnPassword(general, passwords, requestHeaders),
    ).resolves.toEqual({
      ok: false,
      error: WRONG_CURRENT_PASSWORD,
      fieldErrors: { currentPassword: WRONG_CURRENT_PASSWORD },
    });
  });

  it("solo el administrador general; DEMO es de solo lectura", async () => {
    await expect(
      changeOwnPassword(branchAdmin, passwords, requestHeaders),
    ).resolves.toEqual({ ok: false, error: FORBIDDEN });
    await expect(
      changeOwnPassword(demo, passwords, requestHeaders),
    ).resolves.toEqual({ ok: false, error: DEMO_READ_ONLY });
    expect(changePassword).not.toHaveBeenCalled();
  });
});
