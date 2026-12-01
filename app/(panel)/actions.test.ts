import { beforeEach, describe, expect, it, vi } from "vitest";

const cookieStore = vi.hoisted(() => ({ set: vi.fn() }));
const redirect = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
);
const authService = vi.hoisted(() => ({
  signOut: vi.fn(),
  getCurrentUser: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: async () => cookieStore }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/services/auth", () => authService);
vi.mock("@/services/profile", () => ({
  updateAvatar: vi.fn(),
  removeAvatar: vi.fn(),
}));

const { logoutAction } = await import("./actions");

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  authService.signOut.mockResolvedValue(undefined);
  authService.getCurrentUser.mockResolvedValue(null);
});

describe("logoutAction", () => {
  it("cierra la sesión, deja el aviso de un solo uso y va a /login sin parámetros", async () => {
    await expect(logoutAction()).rejects.toThrow("NEXT_REDIRECT:/login");
    expect(redirect).toHaveBeenCalledWith("/login");
    expect(cookieStore.set).toHaveBeenCalledWith(
      "cym_flash",
      "logout",
      expect.objectContaining({ path: "/", maxAge: 60 }),
    );
  });

  it("si falla y la sesión sigue abierta, devuelve el error para el toast", async () => {
    authService.signOut.mockRejectedValue(new Error("db caída"));
    authService.getCurrentUser.mockResolvedValue({ id: "u1" });
    await expect(logoutAction()).resolves.toEqual({
      ok: false,
      error: "No se pudo cerrar la sesión. Inténtalo de nuevo.",
    });
    expect(redirect).not.toHaveBeenCalled();
    expect(cookieStore.set).not.toHaveBeenCalled();
  });

  it("si falla pero la sesión ya no existe, igual va al login", async () => {
    authService.signOut.mockRejectedValue(new Error("sesión vencida"));
    await expect(logoutAction()).rejects.toThrow("NEXT_REDIRECT:/login");
  });

  it("si no se puede comprobar la sesión, devuelve el error", async () => {
    authService.signOut.mockRejectedValue(new Error("db caída"));
    authService.getCurrentUser.mockRejectedValue(new Error("db caída"));
    await expect(logoutAction()).resolves.toMatchObject({ ok: false });
    expect(redirect).not.toHaveBeenCalled();
  });
});
