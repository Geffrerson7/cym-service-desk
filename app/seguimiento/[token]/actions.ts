"use server";

import { refresh } from "next/cache";
import { cookies, headers } from "next/headers";

import {
  type ActionResult,
  failFromZod,
  fail,
  UNEXPECTED_ERROR,
} from "@/lib/action-result";
import { trackingPath } from "@/lib/order-number";
import { trackingAccessSchema } from "@/lib/schemas/tracking";
import {
  TRACKING_ACCESS_COOKIE,
  TRACKING_ACCESS_SECONDS,
} from "@/lib/tracking-access";
import { verifyTrackingDocument } from "@/services/tracking";

/** Opciones de la cookie: solo viaja a la página de este enlace. */
function accessCookieOptions(token: string, maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: trackingPath(token),
    maxAge,
  };
}

/** El cliente escribe el DNI o RUC del titular para ver su orden (HU-20). */
export async function verifyTrackingAction(
  token: string,
  _previous: ActionResult<null> | null,
  formData: FormData,
): Promise<ActionResult<null>> {
  const parsed = trackingAccessSchema.safeParse({
    document: formData.get("document"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  try {
    const result = await verifyTrackingDocument(
      token,
      parsed.data,
      await headers(),
    );
    if (!result.ok) return result;

    (await cookies()).set(
      TRACKING_ACCESS_COOKIE,
      result.data.access,
      accessCookieOptions(token, TRACKING_ACCESS_SECONDS),
    );
  } catch (error) {
    // Sin el documento ni el token en el registro.
    console.error(
      "[verifyTrackingAction] error inesperado:",
      error instanceof Error ? error.name : "desconocido",
    );
    return fail(UNEXPECTED_ERROR);
  }
  refresh();
  return { ok: true, data: null };
}

/** "Salir": borra el acceso de este navegador (útil en un equipo compartido). */
export async function leaveTrackingAction(token: string): Promise<void> {
  (await cookies()).set(
    TRACKING_ACCESS_COOKIE,
    "",
    accessCookieOptions(token, 0),
  );
  refresh();
}
