"use client";

import { useActionState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

import { demoLoginAction } from "./actions";

/**
 * "Entrar como demo" (skill demo-mode). Un formulario sin campos: la Server
 * Action inicia sesión en el servidor con la cuenta DEMO. Las credenciales
 * nunca llegan al navegador. Solo se muestra si DEMO_MODE=true (lo decide la
 * página en el servidor).
 */
export function DemoLoginButton() {
  const [state, formAction, isPending] = useActionState(demoLoginAction, null);
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="flex items-center gap-3 text-sm text-fg-muted">
        <span aria-hidden="true" className="h-px flex-1 bg-line" />o
        <span aria-hidden="true" className="h-px flex-1 bg-line" />
      </div>
      {state && !state.ok ? <Alert variant="error">{state.error}</Alert> : null}
      <Button
        type="submit"
        variant="secondary"
        pending={isPending}
        className="w-full"
        aria-describedby="demo-login-help"
      >
        {isPending ? "Entrando…" : "Entrar como demo"}
      </Button>
      <p id="demo-login-help" className="text-center text-sm text-fg-muted">
        Recorre el sistema con datos de ejemplo, en solo lectura.
      </p>
    </form>
  );
}
