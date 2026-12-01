import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@/services/auth";
import { DEMO_READ_ONLY } from "@/services/authorization";

const repo = vi.hoisted(() => ({ replaceAvatarPublicId: vi.fn() }));
const media = vi.hoisted(() => ({
  isMediaConfigured: vi.fn(),
  uploadImage: vi.fn(),
  deleteImage: vi.fn(),
}));
vi.mock("@/repositories/user-repository", () => repo);
vi.mock("@/services/media", () => media);

const { removeAvatar, updateAvatar, MEDIA_UNAVAILABLE } =
  await import("@/services/profile");

const user: SessionUser = {
  id: "u1",
  name: "Rosa Quispe",
  email: "rosa@cym.pe",
  role: "ADMIN_SUCURSAL",
  branchId: "b1",
  branchName: "Trujillo Centro",
  avatarUrl: null,
};
const demo: SessionUser = { ...user, role: "DEMO" };
const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
]);

beforeEach(() => {
  vi.clearAllMocks();
  media.isMediaConfigured.mockReturnValue(true);
  media.uploadImage.mockResolvedValue("cym/avatars/nueva");
  repo.replaceAvatarPublicId.mockResolvedValue(null);
});

describe("updateAvatar", () => {
  it("sube la foto a Cloudinary y guarda solo su public_id", async () => {
    await expect(updateAvatar(user, PNG)).resolves.toEqual({
      ok: true,
      data: null,
    });
    expect(media.uploadImage).toHaveBeenCalledWith(PNG, "cym/avatars");
    expect(repo.replaceAvatarPublicId).toHaveBeenCalledWith(
      "u1",
      "cym/avatars/nueva",
    );
  });

  it("al reemplazarla, borra la foto anterior de Cloudinary", async () => {
    repo.replaceAvatarPublicId.mockResolvedValue("cym/avatars/vieja");
    await updateAvatar(user, PNG);
    expect(media.deleteImage).toHaveBeenCalledWith("cym/avatars/vieja");
  });

  it("si borrar la anterior falla, la nueva foto igual queda guardada", async () => {
    repo.replaceAvatarPublicId.mockResolvedValue("cym/avatars/vieja");
    media.deleteImage.mockRejectedValue(new Error("red"));
    await expect(updateAvatar(user, PNG)).resolves.toMatchObject({ ok: true });
  });

  it("rechaza un archivo que no es JPG, PNG ni WebP sin subirlo", async () => {
    const svg = new TextEncoder().encode("<svg></svg>");
    await expect(updateAvatar(user, svg)).resolves.toEqual({
      ok: false,
      error: "La foto debe ser una imagen JPG, PNG o WebP.",
    });
    expect(media.uploadImage).not.toHaveBeenCalled();
  });

  it("la cuenta demo es de solo lectura", async () => {
    await expect(updateAvatar(demo, PNG)).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    expect(media.uploadImage).not.toHaveBeenCalled();
  });

  it("si Cloudinary no está configurado, responde con un mensaje claro", async () => {
    media.isMediaConfigured.mockReturnValue(false);
    await expect(updateAvatar(user, PNG)).resolves.toEqual({
      ok: false,
      error: MEDIA_UNAVAILABLE,
    });
  });
});

describe("removeAvatar", () => {
  it("vuelve a las iniciales y borra la foto de Cloudinary", async () => {
    repo.replaceAvatarPublicId.mockResolvedValue("cym/avatars/vieja");
    await expect(removeAvatar(user)).resolves.toEqual({ ok: true, data: null });
    expect(repo.replaceAvatarPublicId).toHaveBeenCalledWith("u1", null);
    expect(media.deleteImage).toHaveBeenCalledWith("cym/avatars/vieja");
  });

  it("la cuenta demo es de solo lectura", async () => {
    await expect(removeAvatar(demo)).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
  });
});
