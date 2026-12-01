"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { useToast } from "@/components/ui/toast";

import { type BranchChoice, ChangeBranchForm, StaffForm } from "./staff-form";

/** "Nueva cuenta": abre el formulario en un modal. */
export function CreateStaffButton({
  branches,
  disabled = false,
}: {
  /** Solo sucursales activas. */
  branches: BranchChoice[];
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const close = () => setOpen(false);

  return (
    <>
      <Button disabled={disabled} onClick={() => setOpen(true)}>
        Nueva cuenta
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title="Nueva cuenta"
        description="Para un administrador de sucursal o un técnico."
      >
        <StaffForm
          branches={branches}
          onSuccess={() => {
            close();
            toast.success("Cuenta creada correctamente.");
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}

/** "Cambiar sucursal": abre el selector de sucursal en un modal. */
export function ChangeStaffBranchButton({
  member,
  branches,
  disabled = false,
  iconOnly = false,
}: {
  member: { id: string; name: string; branchName: string | null };
  /** Sucursales activas distintas de la actual. */
  branches: BranchChoice[];
  disabled?: boolean;
  /** Botón de ícono con tooltip (en la tabla). */
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const close = () => setOpen(false);
  const isDisabled = disabled || branches.length === 0;

  return (
    <>
      {iconOnly ? (
        <IconButton
          icon="change-branch"
          label="Cambiar sucursal"
          srContext={`de ${member.name}`}
          disabled={isDisabled}
          onClick={() => setOpen(true)}
        />
      ) : (
        <Button
          variant="secondary"
          disabled={isDisabled}
          onClick={() => setOpen(true)}
        >
          Cambiar sucursal<span className="sr-only"> de {member.name}</span>
        </Button>
      )}
      <Dialog
        open={open}
        onClose={close}
        title={`Cambiar de sucursal a ${member.name}`}
        description={`Sucursal actual: ${member.branchName ?? "ninguna"}. Desde el cambio, solo verá y recibirá órdenes de la nueva sucursal.`}
      >
        <ChangeBranchForm
          memberId={member.id}
          branches={branches}
          onSuccess={() => {
            close();
            toast.success(`Sucursal de ${member.name} actualizada.`);
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}
