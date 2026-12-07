import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@/services/auth";
import { DEMO_READ_ONLY, FORBIDDEN } from "@/services/authorization";

const repo = vi.hoisted(() => ({
  findBrand: vi.fn(),
  replaceLogo: vi.fn(),
  updateShowBrandName: vi.fn(),
  listRecentBrandChanges: vi.fn(),
}));
vi.mock("@/repositories/settings-repository", () => repo);

const media = vi.hoisted(() => ({
  isMediaConfigured: vi.fn(),
  uploadImage: vi.fn(),
  deleteImage: vi.fn(),
  logoUrl: vi.fn(),
}));
vi.mock("@/services/media", () => media);

// "use cache" y cacheTag solo existen dentro de Next.js.
vi.mock("next/cache", () => ({ cacheTag: vi.fn() }));

const {
  BRAND_CHANGE_DETAILS,
  BRAND_MEDIA_UNAVAILABLE,
  DEFAULT_BRAND,
  getBrand,
  getBrandSettings,
  restoreLogo,
  setShowBrandName,
  updateLogo,
} = await import("@/services/brand");
const { LOGO_REQUIREMENTS } = await import("@/lib/image-validation");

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
const technician: SessionUser = {
  ...branchAdmin,
  id: "tecnico",
  role: "TECNICO",
};

/** PNG mínimo con su cabecera IHDR. */
function png(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return bytes;
}

beforeEach(() => {
  vi.clearAllMocks();
  repo.findBrand.mockResolvedValue({
    logoPublicId: null,
    iconPublicId: null,
    showBrandName: true,
  });
  repo.replaceLogo.mockResolvedValue({ previous: null });
  repo.updateShowBrandName.mockResolvedValue(true);
  repo.listRecentBrandChanges.mockResolvedValue([]);
  media.isMediaConfigured.mockReturnValue(true);
  media.uploadImage.mockResolvedValue("cym/brand/nuevo");
  media.deleteImage.mockResolvedValue(undefined);
  media.logoUrl.mockImplementation((id: string) => `https://firmada/${id}`);
});

describe("getBrand (logo en cabecera, login, consulta pública e impresión)", () => {
  it("sin logo propio usa el predeterminado", async () => {
    await expect(getBrand()).resolves.toEqual(DEFAULT_BRAND);
  });

  it("con logo propio devuelve su URL firmada y el interruptor", async () => {
    repo.findBrand.mockResolvedValue({
      logoPublicId: "cym/brand/logo",
      iconPublicId: null,
      showBrandName: false,
    });
    await expect(getBrand()).resolves.toEqual({
      logoUrl: "https://firmada/cym/brand/logo",
      showBrandName: false,
    });
  });

  it("sin Cloudinary configurado vuelve al logo predeterminado", async () => {
    repo.findBrand.mockResolvedValue({
      logoPublicId: "cym/brand/logo",
      iconPublicId: null,
      showBrandName: true,
    });
    media.isMediaConfigured.mockReturnValue(false);
    await expect(getBrand()).resolves.toEqual(DEFAULT_BRAND);
  });

  it("sin configuración (seed pendiente) no rompe el logo", async () => {
    repo.findBrand.mockResolvedValue(null);
    await expect(getBrand()).resolves.toEqual(DEFAULT_BRAND);
  });
});

describe("getBrandSettings (HU-34, criterio 5)", () => {
  it.each([admin, demo])("$role ve la pantalla", async (user) => {
    repo.listRecentBrandChanges.mockResolvedValue([
      {
        id: "c1",
        type: "LOGO_UPDATED",
        detail: BRAND_CHANGE_DETAILS.logoUpdated,
        createdAt: new Date("2026-12-07T15:00:00Z"),
        actor: { name: "Dueño" },
      },
    ]);
    await expect(getBrandSettings(user)).resolves.toEqual({
      ...DEFAULT_BRAND,
      hasCustomLogo: false,
      recentChanges: [
        {
          id: "c1",
          type: "LOGO_UPDATED",
          actorName: "Dueño",
          createdAt: new Date("2026-12-07T15:00:00Z"),
          detail: BRAND_CHANGE_DETAILS.logoUpdated,
        },
      ],
    });
  });

  it.each([branchAdmin, technician])(
    "$role no ve Configuración > Marca",
    async (user) => {
      await expect(getBrandSettings(user)).resolves.toBeNull();
      expect(repo.findBrand).not.toHaveBeenCalled();
    },
  );
});

describe("updateLogo (HU-34, criterios 1 y 3)", () => {
  it("sube el logo, lo registra y borra el anterior", async () => {
    repo.replaceLogo.mockResolvedValue({ previous: "cym/brand/viejo" });
    await expect(updateLogo(admin, png(800, 200))).resolves.toEqual({
      ok: true,
      data: null,
    });
    expect(media.uploadImage).toHaveBeenCalledWith(
      expect.any(Uint8Array),
      "cym/brand",
    );
    expect(repo.replaceLogo).toHaveBeenCalledWith({
      actorId: "admin",
      logoPublicId: "cym/brand/nuevo",
      detail: BRAND_CHANGE_DETAILS.logoUpdated,
    });
    expect(media.deleteImage).toHaveBeenCalledWith("cym/brand/viejo");
  });

  it("rechaza una imagen angosta sin subirla", async () => {
    const error = `El logo mide 300 px de ancho. Usa una imagen ${LOGO_REQUIREMENTS}`;
    await expect(updateLogo(admin, png(300, 100))).resolves.toEqual({
      ok: false,
      error,
      fieldErrors: { logo: error },
    });
    expect(media.uploadImage).not.toHaveBeenCalled();
    expect(repo.replaceLogo).not.toHaveBeenCalled();
  });

  it("rechaza un SVG aunque diga ser imagen", async () => {
    const svg = new TextEncoder().encode("<svg><script></script></svg>");
    const result = await updateLogo(admin, svg);
    expect(result.ok).toBe(false);
    expect(media.uploadImage).not.toHaveBeenCalled();
  });

  it("sin Cloudinary configurado no guarda", async () => {
    media.isMediaConfigured.mockReturnValue(false);
    await expect(updateLogo(admin, png(800, 200))).resolves.toEqual({
      ok: false,
      error: BRAND_MEDIA_UNAVAILABLE,
    });
  });

  it("si la base falla, borra la imagen recién subida", async () => {
    repo.replaceLogo.mockRejectedValue(new Error("db"));
    await expect(updateLogo(admin, png(800, 200))).rejects.toThrow("db");
    expect(media.deleteImage).toHaveBeenCalledWith("cym/brand/nuevo");
  });

  it("no falla si no se pudo borrar el logo anterior", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    repo.replaceLogo.mockResolvedValue({ previous: "cym/brand/viejo" });
    media.deleteImage.mockRejectedValue(new Error("cloudinary"));
    const result = await updateLogo(admin, png(800, 200));
    expect(result.ok).toBe(true);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it.each([
    [demo, DEMO_READ_ONLY],
    [branchAdmin, FORBIDDEN],
    [technician, FORBIDDEN],
  ])("$role no puede cambiar el logo", async (user, error) => {
    await expect(updateLogo(user, png(800, 200))).resolves.toEqual({
      ok: false,
      error,
    });
    expect(media.uploadImage).not.toHaveBeenCalled();
  });
});

describe("restoreLogo (HU-34, criterio 5)", () => {
  it("vuelve al predeterminado, lo registra y borra el logo propio", async () => {
    repo.findBrand.mockResolvedValue({
      logoPublicId: "cym/brand/logo",
      iconPublicId: null,
      showBrandName: true,
    });
    repo.replaceLogo.mockResolvedValue({ previous: "cym/brand/logo" });
    await expect(restoreLogo(admin)).resolves.toEqual({
      ok: true,
      data: { changed: true },
    });
    expect(repo.replaceLogo).toHaveBeenCalledWith({
      actorId: "admin",
      logoPublicId: null,
      detail: BRAND_CHANGE_DETAILS.logoRestored,
    });
    expect(media.deleteImage).toHaveBeenCalledWith("cym/brand/logo");
  });

  it("si ya usa el predeterminado no escribe nada", async () => {
    await expect(restoreLogo(admin)).resolves.toEqual({
      ok: true,
      data: { changed: false },
    });
    expect(repo.replaceLogo).not.toHaveBeenCalled();
  });

  it.each([
    [demo, DEMO_READ_ONLY],
    [branchAdmin, FORBIDDEN],
  ])("$role no puede restaurarlo", async (user, error) => {
    await expect(restoreLogo(user)).resolves.toEqual({ ok: false, error });
  });
});

describe("setShowBrandName (HU-34, criterio 4)", () => {
  it.each([
    [true, BRAND_CHANGE_DETAILS.nameShown],
    [false, BRAND_CHANGE_DETAILS.nameHidden],
  ])("guarda %s y lo registra", async (show, detail) => {
    await expect(setShowBrandName(admin, show)).resolves.toEqual({
      ok: true,
      data: { changed: true },
    });
    expect(repo.updateShowBrandName).toHaveBeenCalledWith({
      actorId: "admin",
      showBrandName: show,
      detail,
    });
  });

  it("DEMO no puede cambiarlo", async () => {
    await expect(setShowBrandName(demo, false)).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    expect(repo.updateShowBrandName).not.toHaveBeenCalled();
  });
});
