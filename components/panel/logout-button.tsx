"use client";

import { useActionState, useEffect } from "react";

import { logoutAction } from "@/app/(panel)/actions";
import { LogoutIcon } from "@/components/icons/user-icons";
import { buttonClassName } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";

/**
 * Botón "Cerrar sesión". Si sale bien, el servidor redirige al login; si falla,
 * el error se muestra en un toast y la persona sigue en el panel.
 * `iconOnly`: solo el ícono, con tooltip (al pie de la barra lateral, donde el
 * texto no entra junto al nombre).
 */
export function LogoutButton({ iconOnly = false }: { iconOnly?: boolean }) {
  const toast = useToast();
  const [state, formAction, isPending] = useActionState(logoutAction, null);

  useEffect(() => {
    if (state && !state.ok) toast.error(state.error);
  }, [state, toast]);

  return (
    <form action={formAction}>
      <button
        type="submit"
        aria-label={isPending ? "Cerrando sesión…" : "Cerrar sesión"}
        disabled={isPending}
        aria-busy={isPending || undefined}
        className={buttonClassName(
          "danger-outline",
          iconOnly ? "group relative px-3" : "px-3",
        )}
      >
        {isPending ? (
          <Spinner className="size-5" />
        ) : (
          <LogoutIcon className="size-5" />
        )}
        {iconOnly ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-0 bottom-full z-10 mb-1.5 rounded-md bg-fg px-2 py-1 text-xs font-medium whitespace-nowrap text-surface opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
          >
            Cerrar sesión
          </span>
        ) : (
          <span className="hidden lg:inline" aria-hidden="true">
            {isPending ? "Cerrando sesión…" : "Cerrar sesión"}
          </span>
        )}
      </button>
    </form>
  );
}
