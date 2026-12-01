"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  type ActionResult,
  fail,
  SESSION_EXPIRED,
  UNEXPECTED_ERROR,
} from "@/lib/action-result";
import { FLASH_COOKIE, FLASH_MAX_AGE } from "@/lib/flash";
import { getCurrentUser, signOut } from "@/services/auth";
import { removeAvatar, updateAvatar } from "@/services/profile";

const LOGOUT_FAILED = "No se pudo cerrar la sesión. Inténtalo de nuevo.";

/**
 * Cierra la sesión (HU-01, criterio 5). Cerrar sesión no es una mutación de negocio.
 * Si falla y la sesión sigue abierta, devuelve el error (se muestra en un toast);
 * si la sesión ya no existe (por ejemplo, venció), igual se va al login.
 */
export async function logoutAction(): Promise<ActionResult<null>> {
  try {
    await signOut();
  } catch (error) {
    console.error(
      "[logoutAction] error inesperado:",
      error instanceof Error ? error.name : "desconocido",
    );
    try {
      if (await getCurrentUser()) return fail(LOGOUT_FAILED);
    } catch {
      // No se pudo comprobar la sesión (por ejemplo, la base no responde).
      return fail(LOGOUT_FAILED);
    }
  }
  // Aviso de un solo uso: el login lo muestra en un toast y borra la cookie.
  (await cookies()).set(FLASH_COOKIE, "logout", {
    path: "/",
    maxAge: FLASH_MAX_AGE,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    // La lee el navegador para mostrar el toast; no contiene datos.
    httpOnly: false,
  });
  // Fuera del try/catch: redirect() lanza una excepción interna de Next.js.
  redirect("/login");
}

function logUnexpected(action: string, userId: string, error: unknown) {
  console.error(
    `[${action}] error inesperado (usuario ${userId}):`,
    error instanceof Error ? error.name : "desconocido",
  );
}

/** Cambia la foto de perfil del propio usuario. */
export async function updateAvatarAction(
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  const file = formData.get("avatar");
  if (!(file instanceof File) || file.size === 0) {
    return fail("Elige una foto.", { avatar: "Elige una foto." });
  }

  try {
    // El tipo se valida en el servicio por los bytes del archivo, no por file.type.
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await updateAvatar(user, bytes);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("updateAvatarAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return { ok: true, data: null };
}

/** Quita la foto de perfil (vuelven las iniciales). */
export async function removeAvatarAction(): Promise<ActionResult<null>> {
  const user = await getCurrentUser();
  if (!user) return fail(SESSION_EXPIRED);

  try {
    const result = await removeAvatar(user);
    if (!result.ok) return result;
  } catch (error) {
    logUnexpected("removeAvatarAction", user.id, error);
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return { ok: true, data: null };
}
