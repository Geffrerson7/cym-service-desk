"use client";

import Link from "next/link";
import { type ChangeEvent, useActionState, useState } from "react";

import { Button, buttonClassName } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { ActionResult } from "@/lib/action-result";

import { createStaffAction } from "./actions";

type StaffFormProps = {
  /** Solo sucursales activas. */
  branches: { id: string; name: string }[];
  readOnly: boolean;
};

const EMPTY = { name: "", email: "", password: "", role: "", branchId: "" };
type Field = keyof typeof EMPTY;

export function StaffForm({ branches, readOnly }: StaffFormProps) {
  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(createStaffAction, null);
  // Controlados: conservan lo escrito si el servidor devuelve errores.
  const [values, setValues] = useState(EMPTY);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const disabled = isPending || readOnly;

  function bind(field: Field) {
    return {
      id: field,
      name: field,
      value: values[field],
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        setValues((current) => ({ ...current, [field]: event.target.value })),
      error: errors?.[field],
      disabled,
    };
  }

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <Input {...bind("name")} label="Nombre" required maxLength={80} />
      <Input
        {...bind("email")}
        label="Correo"
        type="email"
        inputMode="email"
        autoComplete="off"
        required
      />
      <div className="flex flex-col gap-1.5">
        <Input
          {...bind("password")}
          label="Contraseña inicial"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          aria-describedby="password-help"
        />
        <p id="password-help" className="text-sm text-fg-muted">
          Al menos 8 caracteres. Entrégala a la persona por un medio seguro.
        </p>
      </div>
      <Select {...bind("role")} label="Rol" required>
        <option value="">Elige el rol</option>
        <option value="ADMIN_SUCURSAL">Administrador de sucursal</option>
        <option value="TECNICO">Técnico</option>
      </Select>
      <Select {...bind("branchId")} label="Sucursal" required>
        <option value="">Elige la sucursal</option>
        {branches.map((branch) => (
          <option key={branch.id} value={branch.id}>
            {branch.name}
          </option>
        ))}
      </Select>

      {state && !state.ok ? (
        <p
          role="alert"
          className="rounded-lg border border-danger px-3 py-2 text-sm text-danger"
        >
          {state.error}
        </p>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href="/configuracion/personal"
          className={buttonClassName("secondary")}
        >
          Cancelar
        </Link>
        <Button type="submit" disabled={disabled}>
          {isPending ? "Guardando…" : "Crear cuenta"}
        </Button>
      </div>
    </form>
  );
}
