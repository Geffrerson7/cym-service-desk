"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { type ActionResult, fail } from "@/lib/action-result";
import { FLASH_COOKIE, FLASH_MAX_AGE } from "@/lib/flash";
import { getCurrentUser, signOut } from "@/services/auth";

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
