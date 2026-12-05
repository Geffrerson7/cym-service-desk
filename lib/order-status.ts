// Estados de la orden en la interfaz: ÚNICO lugar con su etiqueta y sus clases.
// Se renderizan con components/order-status-badge.tsx (ver skill design-system).

import type { OrderStatus } from "@/generated/prisma/enums";

type StatusStyle = { label: string; className: string };

// Clases completas y literales por grupo (Tailwind no detecta clases concatenadas).
const SLATE =
  "border-slate-200 bg-slate-100 text-slate-800 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300";
const SKY =
  "border-sky-200 bg-sky-100 text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300";
const AMBER =
  "border-amber-200 bg-amber-100 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300";
const VIOLET =
  "border-violet-200 bg-violet-100 text-violet-800 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-300";
const ORANGE =
  "border-orange-200 bg-orange-100 text-orange-800 dark:border-orange-800 dark:bg-orange-950/60 dark:text-orange-300";
const EMERALD =
  "border-emerald-200 bg-emerald-100 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300";
const ZINC =
  "border-zinc-200 bg-zinc-100 text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-300";

export const ORDER_STATUS: Record<OrderStatus, StatusStyle> = {
  INGRESADO: { label: "Ingresado", className: SLATE },
  INGRESADO_GARANTIA: { label: "Ingresado por garantía", className: SLATE },
  EN_DIAGNOSTICO: { label: "En diagnóstico", className: SKY },
  EN_REPARACION: { label: "En reparación", className: SKY },
  EVALUACION_GARANTIA: { label: "Evaluación de garantía", className: SKY },
  DERIVADO_A_SERVICIO: { label: "Derivado a servicio", className: SKY },
  ESPERANDO_APROBACION: { label: "Esperando aprobación", className: AMBER },
  ESPERANDO_APROB_STA: {
    label: "Esperando aprobación (marca)",
    className: AMBER,
  },
  ENVIADO_A_STA: { label: "Enviado a la marca", className: VIOLET },
  REINGRESO_GARANTIA_SERV: {
    label: "Reingreso por garantía",
    className: ORANGE,
  },
  LISTO_PARA_ENTREGA: { label: "Listo para entrega", className: EMERALD },
  LISTO_ENTREGA_GARANTIA: {
    label: "Listo para entrega (garantía)",
    className: EMERALD,
  },
  ENTREGADO: { label: "Entregado", className: ZINC },
  CERRADO_NOTA_CREDITO: {
    label: "Cerrado con nota de crédito",
    className: ZINC,
  },
};

/** Estados en el orden del cuadro, para filtros y selectores. */
export const ORDER_STATUS_LIST = Object.keys(ORDER_STATUS) as OrderStatus[];

export function orderStatusLabel(status: OrderStatus): string {
  return ORDER_STATUS[status].label;
}

// ── Vista del cliente (HU-20, punto 26 de docs/prompt-1.md) ─────
// Etiquetas en lenguaje sencillo, con los colores del grupo del estado.

export type PublicStatus =
  "WAITING_APPROVAL" | "READY" | "DELIVERED" | "CREDIT_NOTE" | "IN_PROCESS";

export const PUBLIC_STATUS: Record<PublicStatus, StatusStyle> = {
  WAITING_APPROVAL: { label: "Esperando tu aprobación", className: AMBER },
  READY: { label: "Listo para recojo", className: EMERALD },
  DELIVERED: { label: "Entregado", className: ZINC },
  CREDIT_NOTE: { label: "Cerrado con nota de crédito", className: ZINC },
  IN_PROCESS: { label: "En proceso", className: SKY },
};

/** Estado sencillo que ve el cliente; "En proceso" en cualquier otro estado. */
export function publicStatusOf(status: OrderStatus): PublicStatus {
  switch (status) {
    case "ESPERANDO_APROBACION":
    case "ESPERANDO_APROB_STA":
      return "WAITING_APPROVAL";
    case "LISTO_PARA_ENTREGA":
    case "LISTO_ENTREGA_GARANTIA":
      return "READY";
    case "ENTREGADO":
      return "DELIVERED";
    case "CERRADO_NOTA_CREDITO":
      return "CREDIT_NOTE";
    default:
      return "IN_PROCESS";
  }
}
