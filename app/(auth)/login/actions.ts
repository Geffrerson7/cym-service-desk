"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { type ActionResult, fail, UNEXPECTED_ERROR } from "@/lib/action-result";
import { loginSchema } from "@/lib/schemas/auth";
import {
  INVALID_CREDENTIALS,
  signInAsDemo,
  signInWithPassword,
} from "@/services/auth";

export async function loginAction(
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? INVALID_CREDENTIALS);
  }

  let result: ActionResult<null>;
  try {
    result = await signInWithPassword(parsed.data, await headers());
  } catch (error) {
    // Sin datos personales en el registro (ni correo ni contraseña).
    console.error("[loginAction] error inesperado:", errorName(error));
    return fail(UNEXPECTED_ERROR);
  }
  if (!result.ok) return result;

  // Fuera del try/catch: redirect() lanza una excepción interna de Next.js.
  redirect("/");
}

/**
 * "Entrar como demo": formulario sin campos. El servicio vuelve a comprobar
 * DEMO_MODE y lee las credenciales en el servidor; nunca vienen del navegador.
 */
export async function demoLoginAction(): Promise<ActionResult<null>> {
  let result: ActionResult<null>;
  try {
    result = await signInAsDemo(await headers());
  } catch (error) {
    console.error("[demoLoginAction] error inesperado:", errorName(error));
    return fail(UNEXPECTED_ERROR);
  }
  if (!result.ok) return result;

  // Fuera del try/catch: redirect() lanza una excepción interna de Next.js.
  redirect("/");
}

function errorName(error: unknown): string {
  return error instanceof Error
    ? `${error.name}: ${error.message}`
    : "desconocido";
}
