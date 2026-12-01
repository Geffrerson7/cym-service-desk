"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

import { Button, type ButtonVariant } from "./button";

/**
 * Botón de envío que muestra el spinner mientras el formulario está en curso.
 * Pensado para formularios de filtro con `<Form>` de `next/form` (navegación
 * en el cliente): `useFormStatus` lee el estado del formulario que lo contiene.
 */
export function FormSubmitButton({
  children,
  pendingLabel,
  variant = "secondary",
}: {
  children: ReactNode;
  /** Texto mientras se procesa, por ejemplo "Filtrando…". */
  pendingLabel: string;
  variant?: ButtonVariant;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} pending={pending}>
      {pending ? pendingLabel : children}
    </Button>
  );
}
