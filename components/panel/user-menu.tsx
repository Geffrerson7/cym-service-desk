import { logoutAction } from "@/app/(panel)/actions";
import { LogoutIcon } from "@/components/icons/user-icons";
import { buttonClassName } from "@/components/ui/button";
import { ROLE_LABELS } from "@/lib/roles";
import type { SessionUser } from "@/services/auth";

import { ProfilePhotoButton } from "./profile-photo-button";

/**
 * Usuario actual en la barra superior: foto (editable), nombre, correo,
 * rol y sucursal, y el botón para cerrar sesión.
 */
export function UserMenu({ user }: { user: SessionUser }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex items-center gap-3">
        <ProfilePhotoButton
          name={user.name}
          avatarUrl={user.avatarUrl}
          readOnly={user.role === "DEMO"}
        />
        <div className="hidden max-w-64 min-w-0 sm:block">
          <p className="truncate text-sm font-medium text-fg">{user.name}</p>
          <p className="truncate text-xs text-fg-muted">
            {ROLE_LABELS[user.role]}
            {user.branchName ? ` · ${user.branchName}` : null}
          </p>
        </div>
      </div>
      <form action={logoutAction}>
        <button
          type="submit"
          aria-label="Cerrar sesión"
          className={buttonClassName("danger-outline", "px-3")}
        >
          <LogoutIcon className="size-5" />
          <span className="hidden lg:inline" aria-hidden="true">
            Cerrar sesión
          </span>
        </button>
      </form>
    </div>
  );
}
