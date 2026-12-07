"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import { PlusIcon } from "@/components/icons/action-icons";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { useToast } from "@/components/ui/toast";

import { createBranchAction, updateBranchAction } from "./actions";
import { BranchForm, type BranchValues } from "./branch-form";

/** "Nueva sucursal": abre el formulario en un modal. */
export function CreateBranchButton({
  disabled = false,
  defaultOpen = false,
}: {
  /** Cuenta demo: el botón se ve, pero deshabilitado. */
  disabled?: boolean;
  /** Abrir al cargar (enlace con ?nueva=1). */
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen && !disabled);
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();

  function close() {
    setOpen(false);
    // Quita ?nueva=1 para que el modal no se vuelva a abrir al recargar.
    if (defaultOpen) router.replace(pathname, { scroll: false });
  }

  return (
    <>
      <Button disabled={disabled} onClick={() => setOpen(true)}>
        <PlusIcon className="size-4" />
        Nueva sucursal
      </Button>
      <Dialog open={open} onClose={close} title="Nueva sucursal" size="lg">
        <BranchForm
          action={createBranchAction}
          submitLabel="Crear sucursal"
          onSuccess={() => {
            close();
            toast.success("Sucursal creada correctamente.");
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}

/** "Editar": abre el formulario con los datos de la sucursal en un modal. */
export function EditBranchButton({
  branch,
  disabled = false,
  iconOnly = false,
}: {
  branch: BranchValues & { id: string; canEditPrefix: boolean };
  disabled?: boolean;
  /** Botón de ícono con tooltip (en la tabla). */
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const close = () => setOpen(false);
  const { id, canEditPrefix, ...values } = branch;

  return (
    <>
      {iconOnly ? (
        <IconButton
          icon="edit"
          label="Editar"
          srContext={branch.name}
          disabled={disabled}
          onClick={() => setOpen(true)}
        />
      ) : (
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => setOpen(true)}
        >
          Editar<span className="sr-only"> {branch.name}</span>
        </Button>
      )}
      <Dialog
        open={open}
        onClose={close}
        title={`Editar ${branch.name}`}
        size="lg"
      >
        <BranchForm
          action={updateBranchAction.bind(null, id)}
          initialValues={values}
          canEditPrefix={canEditPrefix}
          submitLabel="Guardar cambios"
          onSuccess={() => {
            close();
            toast.success(`Cambios guardados en ${branch.name}.`);
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}
