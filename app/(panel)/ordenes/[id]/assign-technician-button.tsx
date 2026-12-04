"use client";

import { useActionState, useState } from "react";

import { UserPlusIcon, UserSwapIcon } from "@/components/icons/action-icons";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { ActionResult } from "@/lib/action-result";
import { formatActiveOrders } from "@/lib/order-labels";
import { assignTechnicianSchema } from "@/lib/schemas/order";

import { assignTechnicianAction } from "./actions";

type TechnicianChoice = { id: string; name: string };
/** Técnico elegible con su carga de trabajo (HU-11, criterio 3). */
type TechnicianOption = TechnicianChoice & { activeOrders: number };

/** "Asignar técnico" / "Cambiar técnico" (HU-10). */
export function AssignTechnicianButton({
  orderId,
  orderNumber,
  current,
  technicians,
  willStartDiagnosis,
  disabled = false,
}: {
  orderId: string;
  orderNumber: string;
  current: TechnicianChoice | null;
  /** Técnicos activos de la sucursal de la orden, con sus órdenes activas. */
  technicians: TechnicianOption[];
  /** La orden está en INGRESADO: al asignar pasa a EN_DIAGNOSTICO. */
  willStartDiagnosis: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const close = () => setOpen(false);
  const choices = technicians.filter(
    (technician) => technician.id !== current?.id,
  );
  const label = current ? "Cambiar técnico" : "Asignar técnico";

  return (
    <>
      <Button
        variant={current ? "secondary" : "primary"}
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        {current ? (
          <UserSwapIcon className="size-4" />
        ) : (
          <UserPlusIcon className="size-4" />
        )}
        {label}
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={`${label} · ${orderNumber}`}
        description={
          willStartDiagnosis
            ? "Al asignar el técnico, la orden pasa a En diagnóstico."
            : current
              ? `Técnico actual: ${current.name}.`
              : "El estado de la orden no cambia."
        }
      >
        {choices.length === 0 ? (
          <div className="flex flex-col gap-4">
            <Alert variant="info">
              {current
                ? "No hay otros técnicos activos en la sucursal de la orden."
                : "No hay técnicos activos en la sucursal de la orden."}
            </Alert>
            <div className="flex justify-end">
              <Button variant="secondary" onClick={close}>
                Cerrar
              </Button>
            </div>
          </div>
        ) : (
          <AssignForm
            orderId={orderId}
            technicians={choices}
            submitLabel={label}
            onSuccess={(name) => {
              close();
              toast.success(
                `${name} quedó asignado a la orden ${orderNumber}.`,
              );
            }}
            onCancel={close}
          />
        )}
      </Dialog>
    </>
  );
}

function AssignForm({
  orderId,
  technicians,
  submitLabel,
  onSuccess,
  onCancel,
}: {
  orderId: string;
  technicians: TechnicianOption[];
  submitLabel: string;
  onSuccess: (technicianName: string) => void;
  onCancel: () => void;
}) {
  const [technicianId, setTechnicianId] = useState("");
  const [state, formAction, isPending] = useActionState<
    ActionResult<null> | null,
    FormData
  >(async (previous, formData) => {
    const result = await assignTechnicianAction(orderId, previous, formData);
    if (result.ok) {
      const chosen = technicians.find((item) => item.id === technicianId);
      onSuccess(chosen?.name ?? "El técnico");
    }
    return result;
  }, null);
  const { isValid, errorFor, touch } = useFormValidation(
    assignTechnicianSchema,
    { technicianId },
    state && !state.ok ? state.fieldErrors : undefined,
  );
  const fieldError = errorFor("technicianId");

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <Select
        id="technicianId"
        name="technicianId"
        label="Técnico"
        required
        value={technicianId}
        onChange={(event) => setTechnicianId(event.target.value)}
        onBlur={() => touch("technicianId")}
        error={fieldError}
        disabled={isPending}
      >
        <option value="">Elige el técnico</option>
        {technicians.map((technician) => (
          <option key={technician.id} value={technician.id}>
            {technician.name} — {formatActiveOrders(technician.activeOrders)}
          </option>
        ))}
      </Select>
      {state && !state.ok && !fieldError ? (
        <Alert variant="error">{state.error}</Alert>
      ) : null}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={isPending}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!isValid} pending={isPending}>
          {isPending ? "Guardando…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
