"use client";

import { useEffect } from "react";

import { useToast } from "@/components/ui/toast";
import { FLASH_COOKIE, FLASH_TEXT, readFlash } from "@/lib/flash";

/**
 * Al volver al login después de cerrar sesión, muestra el aviso en un toast
 * y borra la cookie para que no se repita al recargar.
 */
export function LogoutToast() {
  const toast = useToast();

  useEffect(() => {
    const flash = readFlash(document.cookie);
    if (!flash) return;
    document.cookie = `${FLASH_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`;
    toast.success(FLASH_TEXT[flash]);
  }, [toast]);

  return null;
}
