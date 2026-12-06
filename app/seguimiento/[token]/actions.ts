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
import {
  quoteResponseSchema,
  staQuoteResponseSchema,
} from "@/lib/schemas/quote";
import { trackingAccessSchema } from "@/lib/schemas/tracking";
import {
  TRACKING_ACCESS_COOKIE,
  TRACKING_ACCESS_SECONDS,
} from "@/lib/tracking-access";
import {
  respondToQuote,
  respondToStaQuote,
  verifyTrackingDocument,
} from "@/services/tracking";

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

/**
 * El cliente aprueba o rechaza la cotización (HU-27). La cookie de acceso
 * de este enlace se verifica en el servicio; aquí solo se lee.
 */
export async function respondToQuoteAction(
  token: string,
  _previous: ActionResult<{ response: "APPROVED" | "REJECTED" }> | null,
  formData: FormData,
): Promise<ActionResult<{ response: "APPROVED" | "REJECTED" }>> {
  const parsed = quoteResponseSchema.safeParse({
    decision: formData.get("decision"),
    selections: formData
      .getAll("selection")
      .filter((value): value is string => typeof value === "string"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  let result: ActionResult<{ response: "APPROVED" | "REJECTED" }>;
  try {
    result = await respondToQuote(
      token,
      (await cookies()).get(TRACKING_ACCESS_COOKIE)?.value,
      parsed.data,
      await headers(),
    );
  } catch (error) {
    // Sin el token ni datos del cliente en el registro.
    console.error(
      "[respondToQuoteAction] error inesperado:",
      error instanceof Error ? error.name : "desconocido",
    );
    return fail(UNEXPECTED_ERROR);
  }
  // También al fallar: si ya estaba respondida, la página muestra la respuesta.
  refresh();
  return result;
}

/**
 * El cliente aprueba o rechaza la cotización externa de la marca (HU-28). La
 * cookie de acceso de este enlace se verifica en el servicio; aquí solo se lee.
 */
export async function respondToStaQuoteAction(
  token: string,
  _previous: ActionResult<{ response: "APPROVED" | "REJECTED" }> | null,
  formData: FormData,
): Promise<ActionResult<{ response: "APPROVED" | "REJECTED" }>> {
  const parsed = staQuoteResponseSchema.safeParse({
    decision: formData.get("decision"),
  });
  if (!parsed.success) return failFromZod(parsed.error);

  let result: ActionResult<{ response: "APPROVED" | "REJECTED" }>;
  try {
    result = await respondToStaQuote(
      token,
      (await cookies()).get(TRACKING_ACCESS_COOKIE)?.value,
      parsed.data,
      await headers(),
    );
  } catch (error) {
    // Sin el token ni datos del cliente en el registro.
    console.error(
      "[respondToStaQuoteAction] error inesperado:",
      error instanceof Error ? error.name : "desconocido",
    );
    return fail(UNEXPECTED_ERROR);
  }
  // También al fallar: si ya estaba respondida, la página muestra la respuesta.
  refresh();
  return result;
}
