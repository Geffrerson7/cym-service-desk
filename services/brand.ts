// Marca personalizable (HU-34 y HU-35, punto 27 de docs/prompt-1.md): la misma
// para todas las sucursales. Solo el ADMIN_GENERAL la cambia; DEMO solo la ve.
// La marca no depende del usuario, así que su lectura usa "use cache" con la
// etiqueta "brand"; las Server Actions que la cambian llaman a updateTag("brand").

import { cacheTag } from "next/cache";

import type { SettingsChangeType } from "@/generated/prisma/enums";
import { type ActionResult, fail, ok } from "@/lib/action-result";
import {
  type ImageSize,
  validateIconImage,
  validateLogoImage,
} from "@/lib/image-validation";
import * as settingsRepository from "@/repositories/settings-repository";
import type { SessionUser } from "@/services/auth";
import {
  canViewGlobalSettings,
  checkGlobalSettingsMutation,
} from "@/services/authorization";
import {
  deleteImage,
  iconPngUrl,
  isMediaConfigured,
  logoUrl,
  uploadImage,
} from "@/services/media";
import { MISSING_SETTINGS } from "@/services/settings";

/** Etiqueta de caché de la marca (la invalida updateTag en las Server Actions). */
export const BRAND_CACHE_TAG = "brand";
export const BRAND_MEDIA_UNAVAILABLE =
  "La subida de imágenes no está disponible en este momento.";
const BRAND_FOLDER = "cym/brand";

/** Cuántos cambios recientes se muestran en Configuración > Marca. */
export const RECENT_BRAND_CHANGES = 5;

/** Lado del ícono que se muestra en la vista previa de la pantalla. */
const ICON_PREVIEW_SIZE = 180;

export const BRAND_CHANGE_DETAILS = {
  logoUpdated: "Subió un logo nuevo.",
  logoRestored: "Restauró el logo predeterminado.",
  iconUpdated: "Subió un ícono nuevo.",
  iconRestored: "Restauró el ícono predeterminado.",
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

/**
 * Ícono propio como PNG cuadrado de `size` px, en data URL para ImageResponse
 * (app/icon.tsx y app/apple-icon.tsx). null = ícono predeterminado ("Señal").
 * Si Cloudinary falla lanza un error (los errores no quedan en caché) y el
 * ícono cae al predeterminado solo en esa petición.
 */
export async function getBrandIconDataUrl(
  size: number,
): Promise<string | null> {
  "use cache";
  cacheTag(BRAND_CACHE_TAG);
  const settings = await settingsRepository.findBrand();
  if (!settings?.iconPublicId || !isMediaConfigured()) return null;
  const response = await fetch(iconPngUrl(settings.iconPublicId, size));
  if (!response.ok) {
    throw new Error(
      `Cloudinary respondió ${response.status} al pedir el ícono.`,
    );
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  return `data:image/png;base64,${bytes.toString("base64")}`;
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
  /** URL firmada del ícono propio para la vista previa; null = predeterminado. */
  iconUrl: string | null;
  hasCustomIcon: boolean;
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
  const iconPublicId = settings?.iconPublicId ?? null;
  return {
    ...brand,
    hasCustomLogo: Boolean(settings?.logoPublicId),
    iconUrl:
      iconPublicId && isMediaConfigured()
        ? iconPngUrl(iconPublicId, ICON_PREVIEW_SIZE)
        : null,
    hasCustomIcon: Boolean(iconPublicId),
    recentChanges: changes.map((change) => ({
      id: change.id,
      type: change.type,
      actorName: change.actor.name,
      createdAt: change.createdAt,
      detail: change.detail ?? "",
    })),
  };
}

type ReplaceImage = (data: {
  actorId: string;
  publicId: string | null;
  detail: string;
}) => Promise<{ previous: string | null } | undefined>;

/** Lo que distingue al logo del ícono al subirlos o restaurarlos. */
type BrandImageKind = {
  field: "logo" | "icon";
  validate: (
    bytes: Uint8Array,
  ) => { ok: true; size: ImageSize } | { ok: false; error: string };
  currentPublicId: (
    settings: NonNullable<
      Awaited<ReturnType<typeof settingsRepository.findBrand>>
    >,
  ) => string | null;
  replace: ReplaceImage;
  updatedDetail: string;
  restoredDetail: string;
};

const LOGO: BrandImageKind = {
  field: "logo",
  validate: validateLogoImage,
  currentPublicId: (settings) => settings.logoPublicId,
  replace: ({ actorId, publicId, detail }) =>
    settingsRepository.replaceLogo({ actorId, logoPublicId: publicId, detail }),
  updatedDetail: BRAND_CHANGE_DETAILS.logoUpdated,
  restoredDetail: BRAND_CHANGE_DETAILS.logoRestored,
};

const ICON: BrandImageKind = {
  field: "icon",
  validate: validateIconImage,
  currentPublicId: (settings) => settings.iconPublicId,
  replace: ({ actorId, publicId, detail }) =>
    settingsRepository.replaceIcon({ actorId, iconPublicId: publicId, detail }),
  updatedDetail: BRAND_CHANGE_DETAILS.iconUpdated,
  restoredDetail: BRAND_CHANGE_DETAILS.iconRestored,
};

/** Sube la imagen (validada por sus bytes), la registra y borra la anterior. */
async function updateBrandImage(
  kind: BrandImageKind,
  user: SessionUser,
  bytes: Uint8Array,
): Promise<ActionResult<null>> {
  const denied = checkGlobalSettingsMutation(user.role);
  if (denied) return fail(denied);

  const image = kind.validate(bytes);
  if (!image.ok) return fail(image.error, { [kind.field]: image.error });
  if (!isMediaConfigured()) return fail(BRAND_MEDIA_UNAVAILABLE);

  const publicId = await uploadImage(bytes, BRAND_FOLDER);
  let replaced: { previous: string | null } | undefined;
  try {
    replaced = await kind.replace({
      actorId: user.id,
      publicId,
      detail: kind.updatedDetail,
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

/** Vuelve a la imagen predeterminada ("Señal") y borra la propia de Cloudinary. */
async function restoreBrandImage(
  kind: BrandImageKind,
  user: SessionUser,
): Promise<ActionResult<{ changed: boolean }>> {
  const denied = checkGlobalSettingsMutation(user.role);
  if (denied) return fail(denied);

  const settings = await settingsRepository.findBrand();
  if (!settings) throw new Error(MISSING_SETTINGS);
  if (!kind.currentPublicId(settings)) return ok({ changed: false });

  const replaced = await kind.replace({
    actorId: user.id,
    publicId: null,
    detail: kind.restoredDetail,
  });
  await deleteQuietly(replaced?.previous ?? null, user.id);
  return ok({ changed: true });
}

/** Sube el logo propio (HU-34). */
export function updateLogo(
  user: SessionUser,
  bytes: Uint8Array,
): Promise<ActionResult<null>> {
  return updateBrandImage(LOGO, user, bytes);
}

/** "Restaurar logo predeterminado" (HU-34). */
export function restoreLogo(
  user: SessionUser,
): Promise<ActionResult<{ changed: boolean }>> {
  return restoreBrandImage(LOGO, user);
}

/** Sube el ícono propio de la pestaña y del celular (HU-35). */
export function updateIcon(
  user: SessionUser,
  bytes: Uint8Array,
): Promise<ActionResult<null>> {
  return updateBrandImage(ICON, user, bytes);
}

/** "Restaurar ícono predeterminado" (HU-35). */
export function restoreIcon(
  user: SessionUser,
): Promise<ActionResult<{ changed: boolean }>> {
  return restoreBrandImage(ICON, user);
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

/**
 * Para app/icon.tsx y app/apple-icon.tsx: el ícono propio o, si Cloudinary
 * falla, null (ícono predeterminado) en vez de romper la pestaña.
 */
export async function getBrandIconOrDefault(
  size: number,
): Promise<string | null> {
  try {
    return await getBrandIconDataUrl(size);
  } catch (error) {
    console.error(
      "[brand] no se pudo cargar el ícono propio:",
      error instanceof Error ? error.name : "desconocido",
    );
    return null;
  }
}
