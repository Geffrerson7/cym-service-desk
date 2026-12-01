"use client";

import { useSearchParams } from "next/navigation";

import { Alert } from "@/components/ui/alert";

/** Aviso al volver al login después de cerrar sesión (?salida=1). */
export function LoginNotice() {
  const searchParams = useSearchParams();
  if (searchParams.get("salida") !== "1") return null;
  return (
    <Alert variant="success" className="mb-5">
      Cerraste sesión correctamente.
    </Alert>
  );
}
