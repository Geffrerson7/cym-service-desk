import { ROLE_LABELS } from "@/lib/roles";
import type { SessionUser } from "@/services/auth";

import { Avatar } from "./avatar";
import { LogoutButton } from "./logout-button";

/**
 * Usuario actual: foto, nombre, rol y sucursal, y el botón para cerrar sesión.
 * La foto solo se muestra: la cambia el ADMIN_GENERAL (en Personal o, la suya,
 * en Cuenta).
 * - "sidebar": al pie de la barra lateral y del panel del celular. Nombre y
 *   rol siempre visibles; "Cerrar sesión" como ícono con tooltip.
 * - "header": en la cabecera, cuando la barra lateral está oculta.
 */
export function UserMenu({
  user,
  variant = "header",
}: {
  user: SessionUser;
  variant?: "header" | "sidebar";
}) {
  const sidebar = variant === "sidebar";
  return (
    <div
      className={
        sidebar ? "flex w-full items-center gap-3" : "flex items-center gap-3"
      }
    >
      <div
        className={
          sidebar
            ? "flex min-w-0 flex-1 items-center gap-3"
            : "flex items-center gap-3"
        }
      >
        <Avatar name={user.name} url={user.avatarUrl} />
        <div
          className={
            sidebar ? "min-w-0 flex-1" : "hidden max-w-64 min-w-0 sm:block"
          }
        >
          <p className="truncate text-sm font-medium text-fg" title={user.name}>
            {user.name}
          </p>
          <p className="truncate text-xs text-fg-muted">
            {ROLE_LABELS[user.role]}
            {user.branchName ? ` · ${user.branchName}` : null}
          </p>
        </div>
      </div>
      <LogoutButton iconOnly={sidebar} />
    </div>
  );
}
