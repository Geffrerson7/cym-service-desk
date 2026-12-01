// Número de orden y token público. Funciones puras (el correlativo lo emite
// el repositorio de forma atómica con el contador de la sucursal).

import { randomBytes } from "node:crypto";

/** Prefijo de la sucursal + correlativo de 6 dígitos: ("TRU", 123) → "TRU-000123". */
export function formatOrderNumber(prefix: string, sequence: number): string {
  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    throw new RangeError("El correlativo debe ser un entero positivo.");
  }
  return `${prefix}-${String(sequence).padStart(6, "0")}`;
}

/**
 * Token del enlace de seguimiento: 32 bytes aleatorios (256 bits) en base64url.
 * No contiene el número de orden ni nada que se pueda adivinar (HU-04, criterio 5).
 */
export function generateTrackingToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Ruta pública de seguimiento de la orden (HU-20). */
export function trackingPath(token: string): string {
  return `/seguimiento/${token}`;
}
