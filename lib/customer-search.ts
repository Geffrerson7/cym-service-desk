// Búsqueda de clientes por nombre, DNI o RUC y WhatsApp (HU-21, criterio 2).
// Función pura: decide qué columnas compara el repositorio.

export type CustomerSearch = {
  /** Texto para buscar en el nombre o la razón social (sin distinguir mayúsculas). */
  text: string;
  /**
   * Solo si lo escrito es un número (se ignoran espacios, guiones, paréntesis
   * y el "+"): prefijo del DNI o RUC y parte del WhatsApp.
   */
  digits: string | null;
  /**
   * WhatsApp sin el código de país: "+51 987 654 321" se guarda como
   * "987654321", así que también se busca sin el 51.
   */
  whatsappDigits: string | null;
};

export function parseCustomerSearch(query: string): CustomerSearch {
  const text = query.trim();
  const compact = text.replace(/[\s()+-]/g, "");
  const digits = /^\d+$/.test(compact) ? compact : null;
  const whatsappDigits =
    digits && digits.length === 11 && digits.startsWith("519")
      ? digits.slice(2)
      : digits;
  return { text, digits, whatsappDigits };
}

/** WhatsApp de 9 dígitos con espacios para leerlo mejor: "987 654 321". */
export function formatWhatsapp(whatsapp: string): string {
  return /^\d{9}$/.test(whatsapp)
    ? `${whatsapp.slice(0, 3)} ${whatsapp.slice(3, 6)} ${whatsapp.slice(6)}`
    : whatsapp;
}
