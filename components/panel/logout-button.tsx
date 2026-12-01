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
 */
export function LogoutButton() {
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
        className={buttonClassName("danger-outline", "px-3")}
      >
        {isPending ? (
          <Spinner className="size-5" />
        ) : (
          <LogoutIcon className="size-5" />
        )}
        <span className="hidden lg:inline" aria-hidden="true">
          {isPending ? "Cerrando sesión…" : "Cerrar sesión"}
        </span>
      </button>
    </form>
  );
}
