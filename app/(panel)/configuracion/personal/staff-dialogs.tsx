"use client";

import { useState } from "react";

import { PlusIcon } from "@/components/icons/action-icons";
import { AvatarEditor } from "@/components/panel/avatar-editor";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { useToast } from "@/components/ui/toast";

import type { StaffRole } from "@/lib/schemas/staff";

import { removeStaffAvatarAction, updateStaffAvatarAction } from "./actions";

import {
  type BranchChoice,
  ChangeBranchForm,
  EditStaffForm,
  ResetPasswordForm,
  StaffForm,
} from "./staff-form";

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
        <PlusIcon className="size-4" />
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

/** "Editar": foto, nombre, correo y rol en un modal (solo ADMIN_GENERAL). */
export function EditStaffButton({
  member,
  disabled = false,
  iconOnly = false,
}: {
  member: {
    id: string;
    name: string;
    email: string;
    role: StaffRole;
    avatarUrl: string | null;
  };
  disabled?: boolean;
  /** Botón de ícono con tooltip (en la tabla). */
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const close = () => setOpen(false);

  return (
    <>
      {iconOnly ? (
        <IconButton
          icon="edit"
          label="Editar"
          srContext={member.name}
          disabled={disabled}
          onClick={() => setOpen(true)}
        />
      ) : (
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => setOpen(true)}
        >
          Editar<span className="sr-only"> a {member.name}</span>
        </Button>
      )}
      <Dialog
        open={open}
        onClose={close}
        title={`Editar a ${member.name}`}
        description="La sucursal se cambia con la opción “Cambiar sucursal”."
        size="lg"
      >
        {/* Desde md: foto a la izquierda y datos a la derecha; en el celular,
            la foto arriba. */}
        <div className="grid gap-6 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] md:gap-8">
          <section
            aria-labelledby={`photo-${member.id}`}
            className="flex flex-col gap-3 border-b border-line pb-6 md:border-r md:border-b-0 md:pr-8 md:pb-0"
          >
            <h3
              id={`photo-${member.id}`}
              className="text-sm font-semibold text-fg"
            >
              Foto de perfil
            </h3>
            <AvatarEditor
              name={member.name}
              avatarUrl={member.avatarUrl}
              save={updateStaffAvatarAction.bind(null, member.id)}
              remove={removeStaffAvatarAction.bind(null, member.id)}
              idPrefix={`avatar-${member.id}`}
            />
          </section>
          <section
            aria-labelledby={`data-${member.id}`}
            className="flex flex-col gap-3"
          >
            <h3
              id={`data-${member.id}`}
              className="text-sm font-semibold text-fg"
            >
              Datos de la cuenta
            </h3>
            <EditStaffForm
              member={member}
              onSuccess={() => {
                close();
                toast.success("Datos de la cuenta actualizados.");
              }}
              onCancel={close}
            />
          </section>
        </div>
      </Dialog>
    </>
  );
}

/** "Restablecer contraseña": nueva contraseña en un modal; cierra sus sesiones. */
export function ResetPasswordButton({
  member,
  disabled = false,
  iconOnly = false,
}: {
  member: { id: string; name: string };
  disabled?: boolean;
  /** Botón de ícono con tooltip (en la tabla). */
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const close = () => setOpen(false);

  return (
    <>
      {iconOnly ? (
        <IconButton
          icon="reset-password"
          label="Restablecer contraseña"
          srContext={`de ${member.name}`}
          disabled={disabled}
          onClick={() => setOpen(true)}
        />
      ) : (
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => setOpen(true)}
        >
          Restablecer contraseña
          <span className="sr-only"> de {member.name}</span>
        </Button>
      )}
      <Dialog
        open={open}
        onClose={close}
        title={`Restablecer la contraseña de ${member.name}`}
        description="Se cerrarán sus sesiones abiertas y deberá entrar con la nueva contraseña."
      >
        <ResetPasswordForm
          memberId={member.id}
          onSuccess={() => {
            close();
            toast.success(`Contraseña de ${member.name} restablecida.`);
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}
