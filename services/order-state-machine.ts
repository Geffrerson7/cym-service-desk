// Máquina de estados de la orden: ÚNICO lugar donde se definen las transiciones
// permitidas y su responsable, según el cuadro de estados oficial
// (punto 17 de docs/prompt-1.md). Cualquier transición no listada se rechaza.

import type { OrderStatus, Role } from "@/generated/prisma/enums";

/**
 * Responsable de una transición según el cuadro.
 * "ADMIN" = ADMIN_SUCURSAL de la sucursal de la orden o ADMIN_GENERAL.
 * "CLIENTE" = el cliente desde la vista pública (sin cuenta).
 */
export type Actor = "ADMIN" | "TECNICO" | "CLIENTE";

export type TransitionAction =
  // Camino 1 — Servicio técnico
  | "ASSIGN_TECHNICIAN"
  | "DIRECT_SERVICE"
  | "REQUIRE_QUOTE"
  | "NO_SOLUTION"
  | "APPROVE_QUOTE"
  | "REJECT_QUOTE"
  | "FINISH_WORK"
  | "SOLVED_NO_COST"
  | "REQUIRE_PARTS"
  | "DELIVER"
  // Camino 2 — Garantía
  | "WARRANTY_VALID"
  | "WARRANTY_EXPIRED"
  | "CLASSIFY_MISUSE"
  | "CLASSIFY_SOFTWARE"
  | "CLASSIFY_FACTORY_DEFECT"
  | "CONTINUE_TO_DIAGNOSIS"
  | "STA_WARRANTY_APPROVED"
  | "STA_USER_FAULT"
  | "STA_EXTERNAL_QUOTE"
  | "STA_CREDIT_NOTE";

export type Transition = {
  readonly from: OrderStatus;
  readonly action: TransitionAction;
  readonly to: OrderStatus;
  readonly actors: readonly Actor[];
  /** Texto del botón u opción en la interfaz. */
  readonly label: string;
  /**
   * Texto obligatorio para hacer el cambio (HU-14, criterio 3; HU-17,
   * criterio 4). Queda en el historial como detalle del cambio de estado.
   */
  readonly detail?: TransitionDetail;
};

/** Campo de texto obligatorio de una transición: etiqueta y mensaje de error. */
export type TransitionDetail = {
  readonly label: string;
  readonly error: string;
};

const DIAGNOSIS_DETAIL: TransitionDetail = {
  label: "Diagnóstico",
  error: "Escribe el diagnóstico.",
};
const WORK_DETAIL: TransitionDetail = {
  label: "Trabajo realizado",
  error: "Escribe el trabajo realizado.",
};
const CLASSIFICATION_DETAIL: TransitionDetail = {
  label: "Motivo de la clasificación",
  error: "Escribe el motivo de la clasificación.",
};

export const TRANSITIONS: readonly Transition[] = [
  // ── Camino 1 — Servicio técnico ──────────────────────────────
  {
    from: "INGRESADO",
    action: "ASSIGN_TECHNICIAN",
    to: "EN_DIAGNOSTICO",
    actors: ["ADMIN"],
    label: "Asignar técnico",
  },
  {
    from: "EN_DIAGNOSTICO",
    action: "DIRECT_SERVICE",
    to: "EN_REPARACION",
    actors: ["TECNICO"],
    label: "Servicio directo",
  },
  {
    from: "EN_DIAGNOSTICO",
    action: "REQUIRE_QUOTE",
    to: "ESPERANDO_APROBACION",
    actors: ["TECNICO"],
    label: "Requiere cotización",
  },
  {
    from: "EN_DIAGNOSTICO",
    action: "NO_SOLUTION",
    to: "LISTO_PARA_ENTREGA",
    actors: ["TECNICO"],
    label: "Sin solución",
    detail: DIAGNOSIS_DETAIL,
  },
  {
    from: "ESPERANDO_APROBACION",
    action: "APPROVE_QUOTE",
    to: "EN_REPARACION",
    actors: ["CLIENTE"],
    label: "Aprobar cotización",
  },
  {
    from: "ESPERANDO_APROBACION",
    action: "REJECT_QUOTE",
    to: "LISTO_PARA_ENTREGA",
    actors: ["CLIENTE"],
    label: "Rechazar cotización",
  },
  {
    from: "EN_REPARACION",
    action: "FINISH_WORK",
    to: "LISTO_PARA_ENTREGA",
    actors: ["TECNICO"],
    label: "Trabajo terminado",
    detail: WORK_DETAIL,
  },
  {
    from: "REINGRESO_GARANTIA_SERV",
    action: "SOLVED_NO_COST",
    to: "LISTO_PARA_ENTREGA",
    actors: ["ADMIN", "TECNICO"],
    label: "Solucionado",
    detail: WORK_DETAIL,
  },
  {
    from: "REINGRESO_GARANTIA_SERV",
    action: "REQUIRE_PARTS",
    to: "ESPERANDO_APROBACION",
    actors: ["ADMIN", "TECNICO"],
    label: "Requiere repuestos",
  },
  {
    from: "LISTO_PARA_ENTREGA",
    action: "DELIVER",
    to: "ENTREGADO",
    actors: ["ADMIN"],
    label: "Registrar entrega",
  },

  // ── Camino 2 — Garantía ──────────────────────────────────────
  {
    from: "INGRESADO_GARANTIA",
    action: "WARRANTY_VALID",
    to: "EVALUACION_GARANTIA",
    actors: ["ADMIN"],
    label: "Garantía vigente",
  },
  {
    from: "INGRESADO_GARANTIA",
    action: "WARRANTY_EXPIRED",
    to: "EN_DIAGNOSTICO",
    actors: ["ADMIN"],
    label: "Garantía vencida",
  },
  {
    from: "EVALUACION_GARANTIA",
    action: "CLASSIFY_MISUSE",
    to: "DERIVADO_A_SERVICIO",
    actors: ["TECNICO"],
    label: "Mal uso",
    detail: CLASSIFICATION_DETAIL,
  },
  {
    from: "EVALUACION_GARANTIA",
    action: "CLASSIFY_SOFTWARE",
    to: "DERIVADO_A_SERVICIO",
    actors: ["TECNICO"],
    label: "Problema de software/configuración",
    detail: CLASSIFICATION_DETAIL,
  },
  {
    from: "EVALUACION_GARANTIA",
    action: "CLASSIFY_FACTORY_DEFECT",
    to: "ENVIADO_A_STA",
    actors: ["TECNICO"],
    label: "Defecto de fábrica",
    detail: CLASSIFICATION_DETAIL,
  },
  {
    from: "DERIVADO_A_SERVICIO",
    action: "CONTINUE_TO_DIAGNOSIS",
    to: "EN_DIAGNOSTICO",
    actors: ["TECNICO"],
    label: "Continuar con el diagnóstico",
  },
  {
    from: "ENVIADO_A_STA",
    action: "STA_WARRANTY_APPROVED",
    to: "LISTO_ENTREGA_GARANTIA",
    actors: ["ADMIN"],
    label: "Garantía aprobada (reparado o cambiado)",
  },
  {
    from: "ENVIADO_A_STA",
    action: "STA_USER_FAULT",
    to: "LISTO_ENTREGA_GARANTIA",
    actors: ["ADMIN"],
    label: "Falla de usuario",
  },
  {
    from: "ENVIADO_A_STA",
    action: "STA_EXTERNAL_QUOTE",
    to: "ESPERANDO_APROB_STA",
    actors: ["ADMIN"],
    label: "Cotización externa",
  },
  {
    from: "ENVIADO_A_STA",
    action: "STA_CREDIT_NOTE",
    to: "CERRADO_NOTA_CREDITO",
    actors: ["ADMIN"],
    label: "Nota de crédito",
  },
  {
    from: "ESPERANDO_APROB_STA",
    action: "APPROVE_QUOTE",
    to: "LISTO_ENTREGA_GARANTIA",
    actors: ["CLIENTE"],
    label: "Aprobar cotización de la marca",
  },
  {
    from: "ESPERANDO_APROB_STA",
    action: "REJECT_QUOTE",
    to: "LISTO_ENTREGA_GARANTIA",
    actors: ["CLIENTE"],
    label: "Rechazar cotización de la marca",
  },
  {
    from: "LISTO_ENTREGA_GARANTIA",
    action: "DELIVER",
    to: "ENTREGADO",
    actors: ["ADMIN"],
    label: "Registrar entrega",
  },
];

/** Estados finales: la orden ya no admite cambios de estado ni transferencias. */
export const FINAL_STATUS_LIST: readonly OrderStatus[] = [
  "ENTREGADO",
  "CERRADO_NOTA_CREDITO",
];
const FINAL_STATUSES: ReadonlySet<OrderStatus> = new Set(FINAL_STATUS_LIST);

export type TransitionResult =
  | { ok: true; to: OrderStatus }
  | { ok: false; reason: "INVALID_TRANSITION" | "FORBIDDEN_ACTOR" };

/** Valida una transición. Debe llamarse en el servidor antes de cambiar el estado. */
export function resolveTransition(
  from: OrderStatus,
  action: TransitionAction,
  actor: Actor,
): TransitionResult {
  const transition = TRANSITIONS.find(
    (t) => t.from === from && t.action === action,
  );
  if (!transition) return { ok: false, reason: "INVALID_TRANSITION" };
  if (!transition.actors.includes(actor)) {
    return { ok: false, reason: "FORBIDDEN_ACTOR" };
  }
  return { ok: true, to: transition.to };
}

/** La acción si el texto es una acción del cuadro; si no, null. */
export function parseTransitionAction(value: string): TransitionAction | null {
  const transition = TRANSITIONS.find((t) => t.action === value);
  return transition ? transition.action : null;
}

/** Texto obligatorio de la transición, o null si no lo exige. */
export function transitionDetail(
  from: OrderStatus,
  action: TransitionAction,
): TransitionDetail | null {
  return (
    TRANSITIONS.find((t) => t.from === from && t.action === action)?.detail ??
    null
  );
}

/**
 * Estados a los que ese responsable puede llevar una orden (por ejemplo, las
 * columnas del tablero que aceptan tarjetas del técnico).
 */
export function targetStatusesFor(actor: Actor): ReadonlySet<OrderStatus> {
  return new Set(
    TRANSITIONS.filter((t) => t.actors.includes(actor)).map((t) => t.to),
  );
}

/** Opciones que la interfaz puede ofrecer a ese responsable en ese estado. */
export function getAvailableActions(
  status: OrderStatus,
  actor: Actor,
): Transition[] {
  return TRANSITIONS.filter(
    (t) => t.from === status && t.actors.includes(actor),
  );
}

/** Una orden está activa mientras no se entregue ni se cierre con nota de crédito. */
export function isActiveStatus(status: OrderStatus): boolean {
  return !FINAL_STATUSES.has(status);
}

/** Responsable del cuadro para un rol del personal. DEMO no es responsable de nada. */
export function actorForRole(role: Role): Actor | null {
  switch (role) {
    case "ADMIN_GENERAL":
    case "ADMIN_SUCURSAL":
      return "ADMIN";
    case "TECNICO":
      return "TECNICO";
    case "DEMO":
      return null;
  }
}
