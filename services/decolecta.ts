// Datos oficiales por documento a través de la API de Decolecta:
// nombre por DNI (RENIEC) y razón social por RUC (SUNAT).
// Solo en el servidor: el token (DECOLECTA_API_TOKEN) nunca llega al navegador.
// Si la consulta falla o tarda, se devuelve null y el dato se escribe a mano.

import { z } from "zod";

import type { CustomerDocumentType } from "@/generated/prisma/enums";

const BASE_URL = "https://api.decolecta.com/v1";
const TIMEOUT_MS = 5000;

const reniecSchema = z.object({
  first_name: z.string().trim().min(1),
  first_last_name: z.string().trim(),
  second_last_name: z.string().trim(),
  document_number: z.string(),
});

const sunatSchema = z.object({
  razon_social: z.string().trim().min(1),
  numero_documento: z.string(),
});

export function isDecolectaConfigured(): boolean {
  return Boolean(process.env.DECOLECTA_API_TOKEN?.trim());
}

// Partículas que van en minúscula dentro de un nombre ("De la Cruz").
const PARTICLES = new Set(["de", "del", "la", "las", "los", "y"]);

/** "DELGADO DE LA CRUZ" → "Delgado de la Cruz". */
export function toNameCase(value: string): string {
  return value
    .toLocaleLowerCase("es-PE")
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) =>
      index > 0 && PARTICLES.has(word)
        ? word
        : word.charAt(0).toLocaleUpperCase("es-PE") + word.slice(1),
    )
    .join(" ");
}

/** GET a Decolecta; null si no hay token, no se encuentra o el servicio falla. */
async function getJson(path: string, numero: string): Promise<unknown> {
  const token = process.env.DECOLECTA_API_TOKEN?.trim();
  if (!token) return null;
  try {
    const response = await fetch(
      `${BASE_URL}${path}?numero=${encodeURIComponent(numero)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    // 400/404/422: documento no encontrado o no válido. Otros: falla del servicio.
    if (!response.ok) {
      if (response.status >= 500 || response.status === 401) {
        console.error(`[decolecta] ${path} respondió ${response.status}.`);
      }
      return null;
    }
    return await response.json();
  } catch (error) {
    // Sin el número de documento en el registro (dato personal).
    console.error(
      `[decolecta] no se pudo consultar ${path}:`,
      error instanceof Error ? error.name : "desconocido",
    );
    return null;
  }
}

/** Nombre completo según RENIEC ("Roxana Karina Delgado Huamani") o null. */
export async function findPersonNameByDni(dni: string): Promise<string | null> {
  const parsed = reniecSchema.safeParse(await getJson("/reniec/dni", dni));
  if (!parsed.success || parsed.data.document_number !== dni) return null;
  const { first_name, first_last_name, second_last_name } = parsed.data;
  return toNameCase([first_name, first_last_name, second_last_name].join(" "));
}

/** Razón social según SUNAT, tal como está registrada ("REXTIE S.A.C.") o null. */
export async function findCompanyNameByRuc(
  ruc: string,
): Promise<string | null> {
  const parsed = sunatSchema.safeParse(await getJson("/sunat/ruc", ruc));
  if (!parsed.success || parsed.data.numero_documento !== ruc) return null;
  return parsed.data.razon_social.replace(/\s+/g, " ");
}

/** Nombre (DNI) o razón social (RUC) oficial del documento. */
export function findOfficialName(
  documentType: CustomerDocumentType,
  documentNumber: string,
): Promise<string | null> {
  return documentType === "DNI"
    ? findPersonNameByDni(documentNumber)
    : findCompanyNameByRuc(documentNumber);
}
