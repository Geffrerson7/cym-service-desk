// Migas de pan de la zona privada (componentes/ui/breadcrumbs.tsx).
// Funciones puras: qué niveles mostrar y a cuál vuelve el celular.

import type { Role } from "@/generated/prisma/enums";

/** Un nivel de la ruta. Sin `href` es texto (por ejemplo, "Configuración"). */
export type Crumb = { label: string; href?: string };

export const HOME_CRUMB: Crumb = { label: "Inicio", href: "/" };

/** Grupo del menú sin página propia: se muestra como texto, sin enlace. */
export const SETTINGS_CRUMB: Crumb = { label: "Configuración" };

/** "Órdenes" o, para el técnico, "Mis órdenes" (como en el menú). */
export function ordersCrumb(role: Role, href = "/ordenes"): Crumb {
  return { label: role === "TECNICO" ? "Mis órdenes" : "Órdenes", href };
}

/**
 * Nivel al que vuelve el celular (solo se muestra el anterior): el último con
 * enlace antes de la pantalla actual. null si no hay ninguno.
 */
export function parentCrumb(
  items: readonly Crumb[],
): { label: string; href: string } | null {
  for (let index = items.length - 2; index >= 0; index -= 1) {
    const item = items[index];
    if (item?.href) return { label: item.label, href: item.href };
  }
  return null;
}
