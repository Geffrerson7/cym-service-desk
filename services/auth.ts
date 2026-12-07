// Inicio y cierre de sesión, y lectura del usuario actual (HU-01).
// El rol y la sucursal SIEMPRE se cargan desde la base, nunca desde la sesión.

import { isAPIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import type { Role } from "@/generated/prisma/enums";
import {
  type ActionResult,
  fail,
  ok,
  TOO_MANY_ATTEMPTS,
} from "@/lib/action-result";
import { auth } from "@/lib/auth";
import { isDemoMode } from "@/lib/demo";
import { getClientIp } from "@/lib/request";
import type { LoginInput } from "@/lib/schemas/auth";
import {
  hitRateLimit,
  resetRateLimit,
} from "@/repositories/rate-limit-repository";
import {
  findStaffUserById,
  findUserAuthStatusByEmail,
} from "@/repositories/user-repository";
import { avatarUrl, isMediaConfigured } from "@/services/media";

export const INVALID_CREDENTIALS = "Usuario o contraseña incorrectos";
export { TOO_MANY_ATTEMPTS };

const LOGIN_WINDOW_SECONDS = 15 * 60;
/** Intentos por correo en la ventana (se reinicia al entrar bien). */
const MAX_ATTEMPTS_PER_EMAIL = 5;
/** Intentos por IP en la ventana (varias personas pueden compartir IP). */
const MAX_ATTEMPTS_PER_IP = 30;

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  branchId: string | null;
  branchName: string | null;
  /** URL firmada de la foto de perfil (Cloudinary); null = se muestran las iniciales. */
  avatarUrl: string | null;
};

export async function signInWithPassword(
  input: LoginInput,
  requestHeaders: Headers,
): Promise<ActionResult<null>> {
  const email = input.email.trim().toLowerCase();
  const emailKey = `login:email:${email}`;
  const ipKey = `login:ip:${getClientIp(requestHeaders)}`;

  const [emailAttempts, ipAttempts] = await Promise.all([
    hitRateLimit(emailKey, LOGIN_WINDOW_SECONDS),
    hitRateLimit(ipKey, LOGIN_WINDOW_SECONDS),
  ]);
  if (
    emailAttempts > MAX_ATTEMPTS_PER_EMAIL ||
    ipAttempts > MAX_ATTEMPTS_PER_IP
  ) {
    return fail(TOO_MANY_ATTEMPTS);
  }

  // Cuenta inexistente o desactivada: el mismo mensaje, sin revelar el motivo.
  const account = await findUserAuthStatusByEmail(email);
  if (!account || !account.isActive) return fail(INVALID_CREDENTIALS);

  try {
    await auth.api.signInEmail({
      body: { email, password: input.password },
      headers: requestHeaders,
    });
  } catch (error) {
    if (isAPIError(error)) return fail(INVALID_CREDENTIALS);
    throw error;
  }

  await resetRateLimit(emailKey);
  return ok(null);
}

// ── "Entrar como demo" (skill demo-mode) ───────────────────────

export const DEMO_UNAVAILABLE = "La demo no está disponible en este momento.";
/** Ingresos a la demo por IP en la ventana (cada uno abre una sesión). */
const MAX_DEMO_LOGINS_PER_IP = 20;

/**
 * Inicia sesión con la cuenta DEMO en el servidor. Las credenciales salen de
 * DEMO_USER_EMAIL y DEMO_USER_PASSWORD y nunca llegan al navegador. Solo con
 * DEMO_MODE=true y solo si la cuenta existe, está activa y tiene el rol DEMO:
 * si falta algo, el mismo mensaje, sin revelar el motivo.
 */
export async function signInAsDemo(
  requestHeaders: Headers,
): Promise<ActionResult<null>> {
  if (!isDemoMode()) return fail(DEMO_UNAVAILABLE);
  const email = process.env.DEMO_USER_EMAIL?.trim().toLowerCase();
  const password = process.env.DEMO_USER_PASSWORD;
  if (!email || !password) return fail(DEMO_UNAVAILABLE);

  const attempts = await hitRateLimit(
    `login:demo:ip:${getClientIp(requestHeaders)}`,
    LOGIN_WINDOW_SECONDS,
  );
  if (attempts > MAX_DEMO_LOGINS_PER_IP) return fail(TOO_MANY_ATTEMPTS);

  const account = await findUserAuthStatusByEmail(email);
  if (!account || !account.isActive || account.role !== "DEMO") {
    return fail(DEMO_UNAVAILABLE);
  }

  try {
    await auth.api.signInEmail({
      body: { email, password },
      headers: requestHeaders,
    });
  } catch (error) {
    if (isAPIError(error)) return fail(DEMO_UNAVAILABLE);
    throw error;
  }
  return ok(null);
}

export async function signOut(): Promise<void> {
  await auth.api.signOut({ headers: await headers() });
}

/** Usuario actual o null. Se deduplica dentro de cada petición. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  const user = await findStaffUserById(session.user.id);
  if (!user || !user.isActive) return null;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    branchId: user.branchId,
    branchName: user.branch?.name ?? null,
    avatarUrl:
      user.avatarPublicId && isMediaConfigured()
        ? avatarUrl(user.avatarPublicId)
        : null,
  };
});

/** Usuario actual; si no hay sesión válida, redirige al inicio de sesión. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
