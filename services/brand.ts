// Marca personalizable (HU-34, punto 27 de docs/prompt-1.md): la misma para
// todas las sucursales. Solo el ADMIN_GENERAL la cambia; DEMO solo la ve.
// La marca no depende del usuario, así que su lectura usa "use cache" con la
// etiqueta "brand"; las Server Actions que la cambian llaman a updateTag("brand").

import { cacheTag } from "next/cache";

import type { SettingsChangeType } from "@/generated/prisma/enums";
import { type ActionResult, fail, ok } from "@/lib/action-result";
import { validateLogoImage } from "@/lib/image-validation";
import * as settingsRepository from "@/repositories/settings-repository";
import type { SessionUser } from "@/services/auth";
import {
  canViewGlobalSettings,
  checkGlobalSettingsMutation,
} from "@/services/authorization";
import {
  deleteImage,
  isMediaConfigured,
  logoUrl,
  uploadImage,
} from "@/services/media";
import { MISSING_SETTINGS } from "@/services/settings";

/** Etiqueta de caché de la marca (la invalida updateTag en las Server Actions). */
export const BRAND_CACHE_TAG = "brand";
export const BRAND_MEDIA_UNAVAILABLE =
  "La subida de imágenes no está disponible en este momento.";
const LOGO_FOLDER = "cym/brand";

/** Cuántos cambios recientes se muestran en Configuración > Marca. */
export const RECENT_BRAND_CHANGES = 5;

export const BRAND_CHANGE_DETAILS = {
  logoUpdated: "Subió un logo nuevo.",
  logoRestored: "Restauró el logo predeterminado.",
  nameShown: "Activó «Mostrar el nombre junto al logo».",
  nameHidden: "Desactivó «Mostrar el nombre junto al logo».",
} as const;

/** Lo que necesitan los lugares que muestran el logo. */
export type Brand = {
  /** URL firmada del logo propio; null = logo predeterminado ("Señal"). */
  logoUrl: string | null;
  showBrandName: boolean;
};

export const DEFAULT_BRAND: Brand = { logoUrl: null, showBrandName: true };

async function readBrand(): Promise<Brand> {
  const settings = await settingsRepository.findBrand();
  // Sin configuración (seed pendiente) se muestra la marca predeterminada:
  // el logo no debe impedir iniciar sesión ni consultar una orden.
  if (!settings) return DEFAULT_BRAND;
  return {
    logoUrl:
      settings.logoPublicId && isMediaConfigured()
        ? logoUrl(settings.logoPublicId)
        : null,
    showBrandName: settings.showBrandName,
  };
}

/**
 * Marca vigente para el logo de la cabecera, el login, la consulta pública y
 * la orden impresa. Con el plan gratuito de Cloudinary la URL firmada no
 * vence, así que puede quedar en la caché.
 */
export async function getBrand(): Promise<Brand> {
  "use cache";
  cacheTag(BRAND_CACHE_TAG);
  return readBrand();
}

export type BrandChange = {
  id: string;
  type: SettingsChangeType;
  actorName: string;
  createdAt: Date;
  detail: string;
};

export type BrandSettingsView = Brand & {
  hasCustomLogo: boolean;
  recentChanges: BrandChange[];
};

/** Pantalla Configuración > Marca (sin caché). null si el usuario no puede verla. */
export async function getBrandSettings(
  user: SessionUser,
): Promise<BrandSettingsView | null> {
  if (!canViewGlobalSettings(user.role)) return null;
  const [brand, settings, changes] = await Promise.all([
    readBrand(),
    settingsRepository.findBrand(),
    settingsRepository.listRecentBrandChanges(RECENT_BRAND_CHANGES),
  ]);
  return {
    ...brand,
    hasCustomLogo: Boolean(settings?.logoPublicId),
    recentChanges: changes.map((change) => ({
      id: change.id,
      type: change.type,
      actorName: change.actor.name,
      createdAt: change.createdAt,
      detail: change.detail ?? "",
    })),
  };
}

/** Sube el logo propio (ya validado por sus bytes) y borra el anterior. */
export async function updateLogo(
  user: SessionUser,
  bytes: Uint8Array,
): Promise<ActionResult<null>> {
  const denied = checkGlobalSettingsMutation(user.role);
  if (denied) return fail(denied);

  const image = validateLogoImage(bytes);
  if (!image.ok) return fail(image.error, { logo: image.error });
  if (!isMediaConfigured()) return fail(BRAND_MEDIA_UNAVAILABLE);

  const publicId = await uploadImage(bytes, LOGO_FOLDER);
  let replaced: { previous: string | null } | undefined;
  try {
    replaced = await settingsRepository.replaceLogo({
      actorId: user.id,
      logoPublicId: publicId,
      detail: BRAND_CHANGE_DETAILS.logoUpdated,
    });
  } catch (error) {
    // No dejar en Cloudinary una imagen que la base no referencia.
    await deleteQuietly(publicId, user.id);
    throw error;
  }
  if (!replaced) {
    await deleteQuietly(publicId, user.id);
    throw new Error(MISSING_SETTINGS);
  }
  await deleteQuietly(replaced.previous, user.id);
  return ok(null);
}

/** Vuelve al logo predeterminado ("Señal") y borra el propio de Cloudinary. */
export async function restoreLogo(
  user: SessionUser,
): Promise<ActionResult<{ changed: boolean }>> {
  const denied = checkGlobalSettingsMutation(user.role);
  if (denied) return fail(denied);

  const settings = await settingsRepository.findBrand();
  if (!settings) throw new Error(MISSING_SETTINGS);
  if (!settings.logoPublicId) return ok({ changed: false });

  const replaced = await settingsRepository.replaceLogo({
    actorId: user.id,
    logoPublicId: null,
    detail: BRAND_CHANGE_DETAILS.logoRestored,
  });
  await deleteQuietly(replaced?.previous ?? null, user.id);
  return ok({ changed: true });
}

/** Interruptor "Mostrar el nombre junto al logo". */
export async function setShowBrandName(
  user: SessionUser,
  showBrandName: boolean,
): Promise<ActionResult<{ changed: boolean }>> {
  const denied = checkGlobalSettingsMutation(user.role);
  if (denied) return fail(denied);

  const changed = await settingsRepository.updateShowBrandName({
    actorId: user.id,
    showBrandName,
    detail: showBrandName
      ? BRAND_CHANGE_DETAILS.nameShown
      : BRAND_CHANGE_DETAILS.nameHidden,
  });
  return ok({ changed });
}

/** Borrar la imagen anterior no debe deshacer el cambio: si falla, solo se registra. */
async function deleteQuietly(publicId: string | null, userId: string) {
  if (!publicId) return;
  try {
    await deleteImage(publicId);
  } catch (error) {
    console.error(
      `[brand] no se pudo borrar la imagen anterior (usuario ${userId}):`,
      error instanceof Error ? error.name : "desconocido",
    );
  }
}
