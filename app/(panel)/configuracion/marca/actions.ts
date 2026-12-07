"use server";

import { refresh, updateTag } from "next/cache";

import {
  type ActionResult,
  fail,
  failFromZod,
  ok,
  SESSION_EXPIRED,
  UNEXPECTED_ERROR,
} from "@/lib/action-result";
import { showBrandNameSchema } from "@/lib/schemas/settings";
import { getCurrentUser } from "@/services/auth";
import {
  BRAND_CACHE_TAG,
  restoreIcon,
  restoreLogo,
  setShowBrandName,
  updateIcon,
  updateLogo,
} from "@/services/brand";

function logUnexpected(action: string, userId: string, error: unknown) {
  console.error(
    `[${action}] error inesperado (usuario ${userId}):`,
    error instanceof Error ? error.name : "desconocido",
  );
}

/** Invalida la marca en caché y refresca la pantalla actual. */
function brandChanged() {
  updateTag(BRAND_CACHE_TAG);
  refresh();
}

/** Sube el logo propio (solo ADMIN_GENERAL; DEMO se rechaza en el servicio). */
export async function updateLogoAction(
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) {
    return fail("Elige una imagen.", { logo: "Elige una imagen." });
  }

  try {
    // El tipo y el ancho se validan en el servicio por los bytes del archivo.
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await updateLogo(user, bytes);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("updateLogoAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  brandChanged();
  return ok(null);
}

/** "Restaurar logo predeterminado". */
export async function restoreLogoAction(): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  try {
    const result = await restoreLogo(user);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("restoreLogoAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  brandChanged();
  return ok(null);
}

/** Interruptor "Mostrar el nombre junto al logo". */
export async function setShowBrandNameAction(
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const parsed = showBrandNameSchema.safeParse({
    showBrandName: formData.get("showBrandName"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await setShowBrandName(user, parsed.data.showBrandName);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("setShowBrandNameAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  brandChanged();
  return ok(null);
}

/** Sube el ícono de la pestaña y del celular (HU-35). */
export async function updateIconAction(
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const file = formData.get("icon");
  if (!(file instanceof File) || file.size === 0) {
    return fail("Elige una imagen.", { icon: "Elige una imagen." });
  }

  try {
    // Tipo, tamaño y forma cuadrada se validan en el servicio por los bytes.
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await updateIcon(user, bytes);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("updateIconAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  brandChanged();
  return ok(null);
}

/** "Restaurar ícono predeterminado" (HU-35). */
export async function restoreIconAction(): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  try {
    const result = await restoreIcon(user);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("restoreIconAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  brandChanged();
  return ok(null);
}
