// Reglas de permisos por rol. Se aplican SIEMPRE en el servidor;
// ocultar o deshabilitar botones en la interfaz no es suficiente.

import type { Role } from "@/generated/prisma/enums";
import type { OrderScope } from "@/repositories/order-repository";

export const DEMO_READ_ONLY = "La cuenta demo es de solo lectura.";
export const FORBIDDEN = "No tienes permiso para realizar esta acción.";
export const NO_ACCESS = "No tienes acceso a esta sección.";

/** Sucursales, personal, tarifas y marca: ADMIN_GENERAL (y DEMO en solo lectura). */
export function canViewGlobalSettings(role: Role): boolean {
  return role === "ADMIN_GENERAL" || role === "DEMO";
}

/** null si puede modificar la configuración global; si no, el mensaje de error. */
export function checkGlobalSettingsMutation(role: Role): string | null {
  if (role === "DEMO") return DEMO_READ_ONLY;
  if (role !== "ADMIN_GENERAL") return FORBIDDEN;
  return null;
}

// ── Órdenes de servicio ─────────────────────────────────────────

export const ORDER_NO_ACCESS = "No tienes acceso a esta orden";

type OrderActor = { id: string; role: Role; branchId: string | null };

/**
 * Qué órdenes puede ver cada rol (punto 4 de docs/prompt-1.md):
 * ADMIN_GENERAL y DEMO todas; ADMIN_SUCURSAL las de su sucursal;
 * TECNICO solo las asignadas a él. null = ninguna.
 */
export function orderScopeFor(user: OrderActor): OrderScope | null {
  switch (user.role) {
    case "ADMIN_GENERAL":
    case "DEMO":
      return {};
    case "ADMIN_SUCURSAL":
      return user.branchId ? { branchId: user.branchId } : null;
    case "TECNICO":
      return { technicianId: user.id };
  }
}

export function canViewOrder(
  user: OrderActor,
  order: { branchId: string; technicianId: string | null },
): boolean {
  const scope = orderScopeFor(user);
  if (!scope) return false;
  if (scope.branchId && scope.branchId !== order.branchId) return false;
  if (scope.technicianId && scope.technicianId !== order.technicianId) {
    return false;
  }
  return true;
}

/** Registrar órdenes: administradores (DEMO las ve, pero no crea). */
export function canCreateOrders(role: Role): boolean {
  return role === "ADMIN_GENERAL" || role === "ADMIN_SUCURSAL";
}

/**
 * Acciones del "Administrador" del cuadro de estados sobre una orden:
 * el ADMIN_SUCURSAL de la sucursal donde está la orden o el ADMIN_GENERAL.
 * null si puede; si no, el mensaje de error.
 */
export function checkOrderAdminMutation(
  user: OrderActor,
  orderBranchId: string,
): string | null {
  if (user.role === "DEMO") return DEMO_READ_ONLY;
  if (user.role === "ADMIN_GENERAL") return null;
  if (user.role === "ADMIN_SUCURSAL" && user.branchId === orderBranchId) {
    return null;
  }
  return FORBIDDEN;
}

// ── Técnicos y su carga de trabajo (HU-11) ─────────────────────

/**
 * Sucursal cuyos técnicos puede ver el usuario: el ADMIN_SUCURSAL solo la suya;
 * el ADMIN_GENERAL y DEMO cualquiera (undefined = todas, o la del filtro).
 * null = no puede ver la pantalla (técnico).
 */
export function technicianScopeFor(
  user: OrderActor,
): { branchId?: string } | null {
  switch (user.role) {
    case "ADMIN_GENERAL":
    case "DEMO":
      return {};
    case "ADMIN_SUCURSAL":
      return user.branchId ? { branchId: user.branchId } : null;
    case "TECNICO":
      return null;
  }
}

// ── Clientes (HU-21 a HU-23) ────────────────────────────────────

/**
 * Sección de Clientes: solo administradores (punto 8 de docs/prompt-1.md);
 * DEMO la ve en solo lectura. Los clientes son globales: el ADMIN_SUCURSAL
 * también ve a los que dejaron equipos en otra sucursal.
 */
export function canViewCustomers(role: Role): boolean {
  return (
    role === "ADMIN_GENERAL" || role === "ADMIN_SUCURSAL" || role === "DEMO"
  );
}

/**
 * Editar el contacto de un cliente (HU-23): cualquier administrador, porque el
 * cliente es de toda la empresa. null si puede; si no, el mensaje de error.
 */
export function checkCustomerMutation(role: Role): string | null {
  if (role === "DEMO") return DEMO_READ_ONLY;
  if (role === "ADMIN_GENERAL" || role === "ADMIN_SUCURSAL") return null;
  return FORBIDDEN;
}
