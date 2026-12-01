// Aviso de un solo uso entre una redirección del servidor y la página siguiente,
// sin parámetros en la URL. El servidor pone la cookie y el navegador la lee
// y la borra al mostrar el aviso. No lleva datos personales.

export const FLASH_COOKIE = "cym_flash";
/** Segundos de vida: suficiente para la redirección, no para quedarse. */
export const FLASH_MAX_AGE = 60;

export type FlashMessage = "logout";

export const FLASH_TEXT: Record<FlashMessage, string> = {
  logout: "Cerraste sesión correctamente.",
};

/** Lee el aviso de un texto de cookies ("a=1; cym_flash=logout"). */
export function readFlash(cookieHeader: string): FlashMessage | null {
  for (const part of cookieHeader.split(";")) {
    const [name, value] = part.trim().split("=");
    if (name === FLASH_COOKIE && value === "logout") return value;
  }
  return null;
}
