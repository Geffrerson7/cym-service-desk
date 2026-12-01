import { logoutAction } from "@/app/(panel)/actions";
import { Button } from "@/components/ui/button";
import { ROLE_LABELS } from "@/lib/roles";
import type { SessionUser } from "@/services/auth";

/** Nombre, rol y sucursal del propio usuario, con el botón para cerrar sesión. */
export function UserMenu({ user }: { user: SessionUser }) {
  return (
    <div className="flex items-center gap-3">
      <div className="hidden text-right sm:block">
        <p className="text-sm font-medium text-fg">{user.name}</p>
        <p className="text-xs text-fg-muted">
          {ROLE_LABELS[user.role]}
          {user.branchName ? ` · ${user.branchName}` : null}
        </p>
      </div>
      <form action={logoutAction}>
        <Button type="submit" variant="secondary">
          Cerrar sesión
        </Button>
      </form>
    </div>
  );
}
