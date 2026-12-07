import { APIError } from "better-auth/api";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Dependencias externas simuladas: base de datos, Better Auth y Next.js.
const mocks = vi.hoisted(() => ({
  findUserAuthStatusByEmail: vi.fn(),
  findStaffUserById: vi.fn(),
  hitRateLimit: vi.fn(),
  resetRateLimit: vi.fn(),
  signInEmail: vi.fn(),
  getSession: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock("@/repositories/user-repository", () => ({
  findUserAuthStatusByEmail: mocks.findUserAuthStatusByEmail,
  findStaffUserById: mocks.findStaffUserById,
}));
vi.mock("@/repositories/rate-limit-repository", () => ({
  hitRateLimit: mocks.hitRateLimit,
  resetRateLimit: mocks.resetRateLimit,
}));
vi.mock("@/lib/auth", () => ({
  auth: {
    api: { signInEmail: mocks.signInEmail, getSession: mocks.getSession },
  },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

const {
  DEMO_UNAVAILABLE,
  INVALID_CREDENTIALS,
  TOO_MANY_ATTEMPTS,
  getCurrentUser,
  requireUser,
  signInAsDemo,
  signInWithPassword,
} = await import("@/services/auth");

const requestHeaders = new Headers({ "x-forwarded-for": "203.0.113.5" });
const credentials = { email: "Tecnico@CYM.pe ", password: "secreta123" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.hitRateLimit.mockResolvedValue(1);
  mocks.findUserAuthStatusByEmail.mockResolvedValue({
    id: "u1",
    isActive: true,
  });
  mocks.signInEmail.mockResolvedValue({});
});

describe("signInWithPassword (HU-01)", () => {
  it("inicia sesión con credenciales válidas y normaliza el correo", async () => {
    await expect(
      signInWithPassword(credentials, requestHeaders),
    ).resolves.toEqual({ ok: true, data: null });
    expect(mocks.signInEmail).toHaveBeenCalledWith({
      body: { email: "tecnico@cym.pe", password: "secreta123" },
      headers: requestHeaders,
    });
    // Un acierto reinicia el contador del correo.
    expect(mocks.resetRateLimit).toHaveBeenCalledWith(
      "login:email:tecnico@cym.pe",
    );
  });

  it("contraseña incorrecta: mensaje genérico", async () => {
    mocks.signInEmail.mockRejectedValue(
      new APIError("UNAUTHORIZED", { message: "Invalid email or password" }),
    );
    await expect(
      signInWithPassword(credentials, requestHeaders),
    ).resolves.toEqual({ ok: false, error: INVALID_CREDENTIALS });
  });

  it("correo que no existe: el mismo mensaje genérico, sin intentar iniciar sesión", async () => {
    mocks.findUserAuthStatusByEmail.mockResolvedValue(null);
    await expect(
      signInWithPassword(credentials, requestHeaders),
    ).resolves.toEqual({ ok: false, error: INVALID_CREDENTIALS });
    expect(mocks.signInEmail).not.toHaveBeenCalled();
  });

  it("cuenta desactivada: el mismo mensaje genérico, sin revelar el motivo", async () => {
    mocks.findUserAuthStatusByEmail.mockResolvedValue({
      id: "u1",
      isActive: false,
    });
    await expect(
      signInWithPassword(credentials, requestHeaders),
    ).resolves.toEqual({ ok: false, error: INVALID_CREDENTIALS });
    expect(mocks.signInEmail).not.toHaveBeenCalled();
  });

  it("demasiados intentos para el correo: bloquea antes de verificar la contraseña", async () => {
    mocks.hitRateLimit.mockImplementation(async (key: string) =>
      key.startsWith("login:email:") ? 6 : 1,
    );
    await expect(
      signInWithPassword(credentials, requestHeaders),
    ).resolves.toEqual({ ok: false, error: TOO_MANY_ATTEMPTS });
    expect(mocks.signInEmail).not.toHaveBeenCalled();
  });

  it("demasiados intentos desde la misma IP: bloquea", async () => {
    mocks.hitRateLimit.mockImplementation(async (key: string) =>
      key === "login:ip:203.0.113.5" ? 31 : 1,
    );
    await expect(
      signInWithPassword(credentials, requestHeaders),
    ).resolves.toEqual({ ok: false, error: TOO_MANY_ATTEMPTS });
  });

  it("un error inesperado no se disfraza de credenciales incorrectas", async () => {
    mocks.signInEmail.mockRejectedValue(new Error("conexión perdida"));
    await expect(
      signInWithPassword(credentials, requestHeaders),
    ).rejects.toThrow("conexión perdida");
  });
});

describe("getCurrentUser y requireUser", () => {
  const staff = {
    id: "u1",
    name: "Rosa Quispe",
    email: "rosa@cym.pe",
    role: "ADMIN_SUCURSAL",
    isActive: true,
    avatarPublicId: null,
    branchId: "b1",
    branch: { name: "Trujillo Centro" },
  };

  it("sin sesión devuelve null y requireUser redirige al login", async () => {
    mocks.getSession.mockResolvedValue(null);
    await expect(getCurrentUser()).resolves.toBeNull();
    await expect(requireUser()).rejects.toThrow("NEXT_REDIRECT:/login");
  });

  it("carga el rol y la sucursal desde la base, no desde la sesión", async () => {
    mocks.getSession.mockResolvedValue({
      user: { id: "u1", role: "ADMIN_GENERAL" },
    });
    mocks.findStaffUserById.mockResolvedValue(staff);
    await expect(getCurrentUser()).resolves.toEqual({
      id: "u1",
      name: "Rosa Quispe",
      email: "rosa@cym.pe",
      role: "ADMIN_SUCURSAL",
      branchId: "b1",
      branchName: "Trujillo Centro",
      avatarUrl: null,
    });
    expect(mocks.findStaffUserById).toHaveBeenCalledWith("u1");
  });

  it("una cuenta desactivada con sesión vigente queda fuera", async () => {
    mocks.getSession.mockResolvedValue({ user: { id: "u1" } });
    mocks.findStaffUserById.mockResolvedValue({ ...staff, isActive: false });
    await expect(getCurrentUser()).resolves.toBeNull();
  });
});

describe("signInAsDemo (botón «Entrar como demo»)", () => {
  beforeEach(() => {
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv("DEMO_USER_EMAIL", " Demo@Example.com ");
    vi.stubEnv("DEMO_USER_PASSWORD", "Clave-demo-1");
    mocks.findUserAuthStatusByEmail.mockResolvedValue({
      id: "demo",
      isActive: true,
      role: "DEMO",
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("inicia sesión en el servidor con las credenciales del entorno", async () => {
    await expect(signInAsDemo(requestHeaders)).resolves.toEqual({
      ok: true,
      data: null,
    });
    expect(mocks.signInEmail).toHaveBeenCalledWith({
      body: { email: "demo@example.com", password: "Clave-demo-1" },
      headers: requestHeaders,
    });
    expect(mocks.hitRateLimit).toHaveBeenCalledWith(
      "login:demo:ip:203.0.113.5",
      expect.any(Number),
    );
  });

  it.each(["false", ""])("con DEMO_MODE=%s no hace nada", async (value) => {
    vi.stubEnv("DEMO_MODE", value);
    await expect(signInAsDemo(requestHeaders)).resolves.toEqual({
      ok: false,
      error: DEMO_UNAVAILABLE,
    });
    expect(mocks.hitRateLimit).not.toHaveBeenCalled();
    expect(mocks.signInEmail).not.toHaveBeenCalled();
  });

  it.each(["DEMO_USER_EMAIL", "DEMO_USER_PASSWORD"])(
    "sin %s la demo no está disponible",
    async (name) => {
      vi.stubEnv(name, "");
      await expect(signInAsDemo(requestHeaders)).resolves.toEqual({
        ok: false,
        error: DEMO_UNAVAILABLE,
      });
      expect(mocks.signInEmail).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["no existe", null],
    ["está desactivada", { id: "demo", isActive: false, role: "DEMO" }],
    // Si DEMO_USER_EMAIL apunta por error a otra cuenta, no se usa.
    [
      "no tiene el rol DEMO",
      { id: "a", isActive: true, role: "ADMIN_GENERAL" },
    ],
  ])(
    "si la cuenta %s, el mismo mensaje sin revelar el motivo",
    async (_case, account) => {
      mocks.findUserAuthStatusByEmail.mockResolvedValue(account);
      await expect(signInAsDemo(requestHeaders)).resolves.toEqual({
        ok: false,
        error: DEMO_UNAVAILABLE,
      });
      expect(mocks.signInEmail).not.toHaveBeenCalled();
    },
  );

  it("si la contraseña del entorno no coincide, la demo no está disponible", async () => {
    mocks.signInEmail.mockRejectedValue(
      new APIError("UNAUTHORIZED", { message: "Invalid email or password" }),
    );
    await expect(signInAsDemo(requestHeaders)).resolves.toEqual({
      ok: false,
      error: DEMO_UNAVAILABLE,
    });
  });

  it("limita los ingresos por IP", async () => {
    mocks.hitRateLimit.mockResolvedValue(21);
    await expect(signInAsDemo(requestHeaders)).resolves.toEqual({
      ok: false,
      error: TOO_MANY_ATTEMPTS,
    });
    expect(mocks.signInEmail).not.toHaveBeenCalled();
  });
});
