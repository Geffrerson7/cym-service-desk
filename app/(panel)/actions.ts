"use server";

import { redirect } from "next/navigation";

import { signOut } from "@/services/auth";

/** Cierra la sesión (HU-01, criterio 5). Cerrar sesión no es una mutación de negocio. */
export async function logoutAction(): Promise<void> {
  try {
    await signOut();
  } catch (error) {
    console.error(
      "[logoutAction] error inesperado:",
      error instanceof Error ? error.name : "desconocido",
    );
  }
  redirect("/login");
}
