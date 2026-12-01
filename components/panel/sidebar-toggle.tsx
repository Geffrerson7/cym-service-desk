"use client";

import {
  SidebarCloseIcon,
  SidebarOpenIcon,
} from "@/components/icons/nav-icons";
import { SIDEBAR_ATTRIBUTE, SIDEBAR_STORAGE_KEY } from "@/lib/sidebar";

/**
 * Oculta o muestra la barra lateral (desde md:). Igual que el botón de tema:
 * cambia un atributo en <html> y guarda la preferencia; los íconos y el texto
 * para lectores de pantalla se alternan solo con CSS (sin estado de React).
 */
export function SidebarToggle() {
  function toggleSidebar() {
    const root = document.documentElement;
    const hidden = root.getAttribute(SIDEBAR_ATTRIBUTE) === "hidden";
    try {
      if (hidden) {
        root.removeAttribute(SIDEBAR_ATTRIBUTE);
        localStorage.removeItem(SIDEBAR_STORAGE_KEY);
      } else {
        root.setAttribute(SIDEBAR_ATTRIBUTE, "hidden");
        localStorage.setItem(SIDEBAR_STORAGE_KEY, "hidden");
      }
    } catch {
      // localStorage no disponible (modo privado): el cambio vale solo para esta visita.
      if (hidden) root.removeAttribute(SIDEBAR_ATTRIBUTE);
      else root.setAttribute(SIDEBAR_ATTRIBUTE, "hidden");
    }
  }

  return (
    <button
      type="button"
      onClick={toggleSidebar}
      aria-controls="sidebar"
      className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-fg-muted hover:bg-muted hover:text-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:outline-none print:hidden"
    >
      {/* Barra visible: ofrecer ocultarla */}
      <SidebarCloseIcon className="size-5 in-data-[sidebar=hidden]:hidden" />
      <span className="sr-only in-data-[sidebar=hidden]:hidden">
        Ocultar el menú lateral
      </span>
      {/* Barra oculta: ofrecer mostrarla */}
      <SidebarOpenIcon className="hidden size-5 in-data-[sidebar=hidden]:block" />
      <span className="sr-only hidden in-data-[sidebar=hidden]:inline">
        Mostrar el menú lateral
      </span>
    </button>
  );
}
