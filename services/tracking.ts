// Consulta de seguimiento del cliente (HU-20). El cliente no tiene cuenta:
// abre el enlace o el QR y escribe el DNI o RUC del titular de la orden.
// Al coincidir, recibe una cookie firmada que vale solo para ese enlace.

import {
  type ActionResult,
  fail,
  ok,
  TOO_MANY_ATTEMPTS,
} from "@/lib/action-result";
import { toLimaPlainDate, formatPlainDate } from "@/lib/dates";
import { type PublicStatus, publicStatusOf } from "@/lib/order-status";
import { getClientIp } from "@/lib/request";
import { formatSchedule, parseStoredSchedule } from "@/lib/schedule";
import type { TrackingAccessInput } from "@/lib/schemas/tracking";
import {
  createTrackingAccess,
  isTrackingTokenFormat,
  verifyTrackingAccess,
} from "@/lib/tracking-access";
import { findOrderByTrackingToken } from "@/repositories/order-repository";
import {
  hitRateLimit,
  resetRateLimit,
} from "@/repositories/rate-limit-repository";

export const ORDER_NOT_FOUND = "No encontramos esta orden";
export const DOCUMENT_MISMATCH =
  "El DNI o RUC no coincide con el del titular de esta orden.";
/** Texto exacto mientras el equipo espera su envío a la marca (decisión HU-17/18). */
export const STA_PENDING_NOTE =
  "Preparando envío al Servicio Técnico Autorizado";
export const STA_SENT_NOTE =
  "Tu equipo está en el Servicio Técnico Autorizado de la marca.";

const TRACKING_WINDOW_SECONDS = 15 * 60;
/** Intentos por enlace: un DNI tiene pocas cifras, así que se limita fuerte. */
const MAX_ATTEMPTS_PER_TOKEN = 5;
/** Intentos por IP (varias personas pueden compartir IP). */
const MAX_ATTEMPTS_PER_IP = 30;

export type PublicOrder = {
  number: string;
  equipment: string;
  receivedOn: string;
  status: PublicStatus;
  /** Detalle adicional del estado (envío a la marca); null si no aplica. */
  statusNote: string | null;
  branch: {
    name: string;
    address: string;
    whatsapp: string;
    schedule: string;
  };
};

export type TrackingView =
  | { status: "not-found" }
  | { status: "locked" }
  | { status: "ok"; order: PublicOrder };

function trackingSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("Falta BETTER_AUTH_SECRET.");
  return secret;
}

/**
 * Lo que ve quien abre el enlace: "no encontrada" si el token no existe,
 * "bloqueada" si aún no escribió el documento (o su acceso venció) y la
 * consulta completa si la cookie es válida para ese token.
 */
export async function getTrackingView(
  token: string,
  accessCookie: string | undefined,
): Promise<TrackingView> {
  if (!isTrackingTokenFormat(token)) return { status: "not-found" };
  const order = await findOrderByTrackingToken(token);
  if (!order) return { status: "not-found" };
  if (!verifyTrackingAccess(accessCookie, token, trackingSecret())) {
    return { status: "locked" };
  }

  const equipment = [order.equipmentType.name, order.brand, order.model]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" · ");

  return {
    status: "ok",
    order: {
      number: order.number,
      equipment,
      receivedOn: formatPlainDate(toLimaPlainDate(order.receivedAt)),
      status: publicStatusOf(order.status),
      statusNote:
        order.status === "ENVIADO_A_STA"
          ? order.staSentAt
            ? STA_SENT_NOTE
            : STA_PENDING_NOTE
          : null,
      branch: {
        name: order.branch.name,
        address: order.branch.address,
        whatsapp: order.branch.whatsapp,
        schedule: formatSchedule(
          parseStoredSchedule(order.branch.openingSchedule),
        ),
      },
    },
  };
}

/**
 * Compara el documento escrito con el del titular. Si coincide, devuelve el
 * valor de la cookie de acceso. Limita los intentos por enlace y por IP.
 */
export async function verifyTrackingDocument(
  token: string,
  input: TrackingAccessInput,
  requestHeaders: Headers,
): Promise<ActionResult<{ access: string }>> {
  if (!isTrackingTokenFormat(token)) return fail(ORDER_NOT_FOUND);

  const tokenKey = `tracking:token:${token}`;
  const ipKey = `tracking:ip:${getClientIp(requestHeaders)}`;
  const [tokenAttempts, ipAttempts] = await Promise.all([
    hitRateLimit(tokenKey, TRACKING_WINDOW_SECONDS),
    hitRateLimit(ipKey, TRACKING_WINDOW_SECONDS),
  ]);
  if (
    tokenAttempts > MAX_ATTEMPTS_PER_TOKEN ||
    ipAttempts > MAX_ATTEMPTS_PER_IP
  ) {
    return fail(TOO_MANY_ATTEMPTS);
  }

  const order = await findOrderByTrackingToken(token);
  if (!order) return fail(ORDER_NOT_FOUND);
  if (order.customer.documentNumber !== input.document) {
    return fail(DOCUMENT_MISMATCH, { document: DOCUMENT_MISMATCH });
  }

  await resetRateLimit(tokenKey);
  return ok({ access: createTrackingAccess(token, trackingSecret()) });
}
