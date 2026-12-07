"use client";

import { type ChangeEvent, useActionState, useState } from "react";

import { KeyIcon, PencilIcon } from "@/components/icons/action-icons";
import { CameraIcon } from "@/components/icons/user-icons";
import { AvatarEditor } from "@/components/panel/avatar-editor";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { ActionResult } from "@/lib/action-result";
import {
  accountUpdateSchema,
  passwordChangeSchema,
} from "@/lib/schemas/account";
import { PASSWORD_RULES_HINT } from "@/lib/schemas/staff";

import {
  changePasswordAction,
  removeOwnAvatarAction,
  updateAccountAction,
  updateOwnAvatarAction,
} from "./actions";

/** "Cambiar foto": sube, cambia o quita la propia foto en un modal. */
export function ChangePhotoButton({
  name,
  avatarUrl,
  disabled = false,
}: {
  name: string;
  avatarUrl: string | null;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button
        variant="secondary"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <CameraIcon className="size-4" />
        Cambiar foto
      </Button>
      <Dialog open={open} onClose={close} title="Foto de perfil">
        <AvatarEditor
          name={name}
          avatarUrl={avatarUrl}
          save={updateOwnAvatarAction}
          remove={removeOwnAvatarAction}
          onDone={close}
          idPrefix="own-avatar"
        />
      </Dialog>
    </>
  );
}

/** "Editar datos": nombre y correo de la propia cuenta en un modal. */
export function EditAccountButton({
  account,
  disabled = false,
}: {
  account: { name: string; email: string };
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const close = () => setOpen(false);
  return (
    <>
      <Button
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="self-start"
      >
        <PencilIcon className="size-4" />
        Editar datos
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title="Editar datos de la cuenta"
        description="El correo es el que usas para iniciar sesión."
      >
        <AccountForm
          account={account}
          onSuccess={() => {
            close();
            toast.success("Datos de la cuenta actualizados.");
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}

function AccountForm({
  account,
  onSuccess,
  onCancel,
}: {
  account: { name: string; email: string };
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState(account);
  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const result = await updateAccountAction(previous, formData);
    if (result.ok) onSuccess();
    return result;
  }, null);
  const { isValid, errorFor, touch } = useFormValidation(
    accountUpdateSchema,
    values,
    state && !state.ok ? state.fieldErrors : undefined,
  );
  const unchanged =
    values.name.trim() === account.name &&
    values.email.trim().toLowerCase() === account.email;

  function bind(field: "name" | "email") {
    return {
      id: `account-${field}`,
      name: field,
      value: values[field],
      onChange: (event: ChangeEvent<HTMLInputElement>) =>
        setValues((current) => ({ ...current, [field]: event.target.value })),
      onBlur: () => touch(field),
      error: errorFor(field),
      disabled: isPending,
    };
  }
  const fieldErrorShown = Boolean(errorFor("name") || errorFor("email"));

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <Input
        {...bind("name")}
        label="Nombre"
        autoComplete="name"
        required
        maxLength={80}
      />
      <Input
        {...bind("email")}
        label="Correo"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
      />
      {state && !state.ok && !fieldErrorShown ? (
        <Alert variant="error">{state.error}</Alert>
      ) : null}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={isPending}>
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={!isValid || unchanged}
          pending={isPending}
        >
          {isPending ? "Guardando…" : "Guardar cambios"}
        </Button>
      </div>
    </form>
  );
}

/** "Cambiar contraseña": pide la actual y la nueva dos veces. */
export function ChangePasswordButton({
  disabled = false,
}: {
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const close = () => setOpen(false);
  return (
    <>
      <Button
        variant="secondary"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="self-start"
      >
        <KeyIcon className="size-4" />
        Cambiar contraseña
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title="Cambiar contraseña"
        description={`${PASSWORD_RULES_HINT} Se cerrarán tus sesiones en otros equipos.`}
      >
        <PasswordForm
          onSuccess={() => {
            close();
            toast.success("Contraseña actualizada.");
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}

type PasswordField = "currentPassword" | "newPassword" | "confirmPassword";

function PasswordForm({
  onSuccess,
  onCancel,
}: {
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const result = await changePasswordAction(previous, formData);
    if (result.ok) onSuccess();
    return result;
  }, null);
  const { isValid, errorFor, touch } = useFormValidation(
    passwordChangeSchema,
    values,
    state && !state.ok ? state.fieldErrors : undefined,
  );

  function bind(field: PasswordField) {
    return {
      id: `password-${field}`,
      name: field,
      type: "password",
      value: values[field],
      onChange: (event: ChangeEvent<HTMLInputElement>) =>
        setValues((current) => ({ ...current, [field]: event.target.value })),
      onBlur: () => touch(field),
      error: errorFor(field),
      disabled: isPending,
      required: true,
      maxLength: 128,
    };
  }
  const fieldErrorShown = (
    ["currentPassword", "newPassword", "confirmPassword"] as const
  ).some((field) => errorFor(field));

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <Input
        {...bind("currentPassword")}
        label="Contraseña actual"
        autoComplete="current-password"
      />
      <Input
        {...bind("newPassword")}
        label="Nueva contraseña"
        autoComplete="new-password"
      />
      <Input
        {...bind("confirmPassword")}
        label="Repite la nueva contraseña"
        autoComplete="new-password"
      />
      {state && !state.ok && !fieldErrorShown ? (
        <Alert variant="error">{state.error}</Alert>
      ) : null}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={isPending}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!isValid} pending={isPending}>
          {isPending ? "Guardando…" : "Cambiar contraseña"}
        </Button>
      </div>
    </form>
  );
}
