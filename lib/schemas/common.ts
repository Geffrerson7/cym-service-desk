import { z } from "zod";

/** Texto obligatorio, sin espacios sobrantes. */
export function requiredText(message: string, max: number) {
  return z
    .string({ error: message })
    .trim()
    .min(1, { error: message })
    .max(max, { error: `Máximo ${max} caracteres.` });
}

/**
 * WhatsApp: celular peruano de 9 dígitos que empieza con 9.
 * Acepta espacios, guiones y el prefijo +51; se guarda solo con los 9 dígitos.
 */
export const whatsappSchema = z
  .string({ error: "Ingresa el número de WhatsApp." })
  .transform((value) => {
    const digits = value.replace(/[\s()-]/g, "").replace(/^\+/, "");
    return digits.length === 11 && digits.startsWith("51")
      ? digits.slice(2)
      : digits;
  })
  .pipe(
    z.string().regex(/^9\d{8}$/, {
      error: "Ingresa un celular de 9 dígitos que empiece con 9.",
    }),
  );
