"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";

import { SwapIcon } from "@/components/icons/action-icons";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useFormValidation } from "@/components/ui/use-form-validation";
import type { ActionResult } from "@/lib/action-result";
import { orderTransferSchema } from "@/lib/schemas/order";
import type { TransferDestination } from "@/services/orders";

import { transferOrderAction } from "./actions";

type TransferResult = ActionResult<{
  branchName: string;
  stillVisible: boolean;
}>;

/**
 * "Transferir a otra sucursal" (HU-24): elige una sucursal activa distinta de
 * la actual y el motivo. La orden queda sin técnico asignado.
 */
export function TransferOrderButton({
  orderId,
  orderNumber,
  currentBranchName,
  technicianName,
  destinations,
  disabled = false,
}: {
  orderId: string;
  orderNumber: string;
  currentBranchName: string;
  technicianName: string | null;
  destinations: TransferDestination[];
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const router = useRouter();
  const close = () => setOpen(false);
  const noDestinations = destinations.length === 0;

  return (
    <>
      <Button
        variant="secondary"
        disabled={disabled || noDestinations}
        title={
          noDestinations
            ? "No hay otra sucursal activa a la cual transferir."
            : undefined
        }
        onClick={() => setOpen(true)}
      >
        <SwapIcon className="size-4" />
        Transferir a otra sucursal
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={`Transferir ${orderNumber}`}
        description={`Sucursal actual: ${currentBranchName}. La orden conserva su número, estado, enlace de seguimiento e historial.`}
      >
        <TransferForm
          orderId={orderId}
          technicianName={technicianName}
          destinations={destinations}
          onSuccess={({ branchName, stillVisible }) => {
            close();
            toast.success(`Orden ${orderNumber} transferida a ${branchName}.`);
            // El administrador de origen ya no puede ver la orden.
            if (!stillVisible) router.push("/ordenes");
          }}
          onCancel={close}
        />
      </Dialog>
    </>
  );
}

function TransferForm({
  orderId,
  technicianName,
  destinations,
  onSuccess,
  onCancel,
}: {
  orderId: string;
  technicianName: string | null;
  destinations: TransferDestination[];
  onSuccess: (data: { branchName: string; stillVisible: boolean }) => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState({ toBranchId: "", reason: "" });
  const [state, formAction, isPending] = useActionState<
    TransferResult | null,
    FormData
  >(async (previous, formData) => {
    const result = await transferOrderAction(orderId, previous, formData);
    if (result.ok) onSuccess(result.data);
    return result;
  }, null);
  const { isValid, errorFor, touch } = useFormValidation(
    orderTransferSchema,
    values,
    state && !state.ok ? state.fieldErrors : undefined,
  );
  const hasFieldError = Boolean(errorFor("toBranchId") || errorFor("reason"));

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <Select
        id="transfer-branch"
        name="toBranchId"
        label="Sucursal de destino"
        required
        value={values.toBranchId}
        onChange={(event) =>
          setValues((current) => ({
            ...current,
            toBranchId: event.target.value,
          }))
        }
        onBlur={() => touch("toBranchId")}
        error={errorFor("toBranchId")}
        disabled={isPending}
      >
        <option value="">Elige la sucursal</option>
        {destinations.map((branch) => (
          <option key={branch.id} value={branch.id}>
            {branch.name}
          </option>
        ))}
      </Select>

      <Textarea
        id="transfer-reason"
        name="reason"
        label="Motivo"
        rows={3}
        maxLength={300}
        required
        value={values.reason}
        onChange={(event) =>
          setValues((current) => ({ ...current, reason: event.target.value }))
        }
        onBlur={() => touch("reason")}
        error={errorFor("reason")}
        disabled={isPending}
        placeholder="Por ejemplo: allí está el técnico especialista en placas."
      />

      <Alert variant="info">
        {technicianName
          ? `Se quitará la asignación de ${technicianName}. `
          : ""}
        El administrador de la sucursal de destino asignará un técnico de su
        sucursal.
      </Alert>

      {state && !state.ok && !hasFieldError ? (
        <Alert variant="error">{state.error}</Alert>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={isPending}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!isValid} pending={isPending}>
          {isPending ? "Guardando…" : "Transferir"}
        </Button>
      </div>
    </form>
  );
}
