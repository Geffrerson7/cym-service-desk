import { ROLE_LABELS } from "@/lib/roles";
import type { SessionUser } from "@/services/auth";

import { Avatar } from "./avatar";
import { LogoutButton } from "./logout-button";

/**
 * Usuario actual en la barra superior: foto, nombre, rol y sucursal, y el
 * botón para cerrar sesión. La foto solo se muestra: la cambia el
 * ADMIN_GENERAL (en Personal o, la suya, en Cuenta).
 */
export function UserMenu({ user }: { user: SessionUser }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex items-center gap-3">
        <Avatar name={user.name} url={user.avatarUrl} />
        <div className="hidden max-w-64 min-w-0 sm:block">
          <p className="truncate text-sm font-medium text-fg">{user.name}</p>
          <p className="truncate text-xs text-fg-muted">
            {ROLE_LABELS[user.role]}
            {user.branchName ? ` · ${user.branchName}` : null}
          </p>
        </div>
      </div>
      <LogoutButton />
    </div>
  );
}
