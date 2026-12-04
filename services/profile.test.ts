import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@/services/auth";
import { DEMO_READ_ONLY, FORBIDDEN } from "@/services/authorization";

const repo = vi.hoisted(() => ({ replaceAvatarPublicId: vi.fn() }));
const staffRepo = vi.hoisted(() => ({ findStaffMember: vi.fn() }));
const media = vi.hoisted(() => ({
  isMediaConfigured: vi.fn(),
  uploadImage: vi.fn(),
  deleteImage: vi.fn(),
}));
vi.mock("@/repositories/user-repository", () => repo);
vi.mock("@/repositories/staff-repository", () => staffRepo);
vi.mock("@/services/media", () => media);

const {
  removeUserAvatar,
  updateUserAvatar,
  ACCOUNT_NOT_FOUND,
  MEDIA_UNAVAILABLE,
} = await import("@/services/profile");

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
  branchName: "Trujillo Centro",
};
const technician: SessionUser = { ...branchAdmin, id: "t1", role: "TECNICO" };
const demo: SessionUser = { ...general, id: "demo", role: "DEMO" };
const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
]);

beforeEach(() => {
  vi.clearAllMocks();
  media.isMediaConfigured.mockReturnValue(true);
  media.uploadImage.mockResolvedValue("cym/avatars/nueva");
  repo.replaceAvatarPublicId.mockResolvedValue(null);
  staffRepo.findStaffMember.mockResolvedValue({ id: "t1", role: "TECNICO" });
});

describe("updateUserAvatar", () => {
  it("el administrador general cambia la foto de una cuenta del personal", async () => {
    await expect(updateUserAvatar(general, "t1", PNG)).resolves.toEqual({
      ok: true,
      data: null,
    });
    expect(media.uploadImage).toHaveBeenCalledWith(PNG, "cym/avatars");
    expect(repo.replaceAvatarPublicId).toHaveBeenCalledWith(
      "t1",
      "cym/avatars/nueva",
    );
  });

  it("el administrador general cambia su propia foto", async () => {
    await updateUserAvatar(general, "admin", PNG);
    expect(staffRepo.findStaffMember).not.toHaveBeenCalled();
    expect(repo.replaceAvatarPublicId).toHaveBeenCalledWith(
      "admin",
      "cym/avatars/nueva",
    );
  });

  it("nadie más cambia fotos, tampoco la propia; DEMO es de solo lectura", async () => {
    for (const user of [branchAdmin, technician]) {
      await expect(updateUserAvatar(user, user.id, PNG)).resolves.toEqual({
        ok: false,
        error: FORBIDDEN,
      });
    }
    await expect(updateUserAvatar(demo, "t1", PNG)).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    expect(media.uploadImage).not.toHaveBeenCalled();
  });

  it("solo cuentas del personal (no otro administrador general)", async () => {
    staffRepo.findStaffMember.mockResolvedValue({
      id: "otro",
      role: "ADMIN_GENERAL",
    });
    await expect(updateUserAvatar(general, "otro", PNG)).resolves.toEqual({
      ok: false,
      error: ACCOUNT_NOT_FOUND,
    });
    staffRepo.findStaffMember.mockResolvedValue(null);
    await expect(updateUserAvatar(general, "x", PNG)).resolves.toEqual({
      ok: false,
      error: ACCOUNT_NOT_FOUND,
    });
  });

  it("al reemplazarla, borra la foto anterior; si eso falla, la nueva queda", async () => {
    repo.replaceAvatarPublicId.mockResolvedValue("cym/avatars/vieja");
    media.deleteImage.mockRejectedValue(new Error("red"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(updateUserAvatar(general, "t1", PNG)).resolves.toMatchObject({
      ok: true,
    });
    expect(media.deleteImage).toHaveBeenCalledWith("cym/avatars/vieja");
  });

  it("rechaza un archivo que no es JPG, PNG ni WebP sin subirlo", async () => {
    const svg = new TextEncoder().encode("<svg></svg>");
    await expect(updateUserAvatar(general, "t1", svg)).resolves.toEqual({
      ok: false,
      error: "La foto debe ser una imagen JPG, PNG o WebP.",
    });
    expect(media.uploadImage).not.toHaveBeenCalled();
  });

  it("si Cloudinary no está configurado, responde con un mensaje claro", async () => {
    media.isMediaConfigured.mockReturnValue(false);
    await expect(updateUserAvatar(general, "t1", PNG)).resolves.toEqual({
      ok: false,
      error: MEDIA_UNAVAILABLE,
    });
  });
});

describe("removeUserAvatar", () => {
  it("vuelve a las iniciales y borra la foto de Cloudinary", async () => {
    repo.replaceAvatarPublicId.mockResolvedValue("cym/avatars/vieja");
    await expect(removeUserAvatar(general, "t1")).resolves.toEqual({
      ok: true,
      data: null,
    });
    expect(repo.replaceAvatarPublicId).toHaveBeenCalledWith("t1", null);
    expect(media.deleteImage).toHaveBeenCalledWith("cym/avatars/vieja");
  });

  it("solo el administrador general", async () => {
    await expect(removeUserAvatar(branchAdmin, "recepcion")).resolves.toEqual({
      ok: false,
      error: FORBIDDEN,
    });
    await expect(removeUserAvatar(demo, "t1")).resolves.toEqual({
      ok: false,
      error: DEMO_READ_ONLY,
    });
    expect(repo.replaceAvatarPublicId).not.toHaveBeenCalled();
  });
});
