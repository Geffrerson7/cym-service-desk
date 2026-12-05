import { describe, expect, it } from "vitest";

import { OrderStatus } from "@/generated/prisma/enums";
import {
  STA_RESOLUTION_LABELS,
  WARRANTY_CAUSE_LABELS,
} from "@/lib/order-labels";
import {
  actorForRole,
  getAvailableActions,
  isActiveStatus,
  parseTransitionAction,
  resolveTransition,
  targetStatusesFor,
  transitionDetail,
  TRANSITIONS,
} from "@/services/order-state-machine";

describe("cuadro de estados — camino 1: servicio técnico", () => {
  it.each([
    ["INGRESADO", "ASSIGN_TECHNICIAN", "ADMIN", "EN_DIAGNOSTICO"],
    ["EN_DIAGNOSTICO", "DIRECT_SERVICE", "TECNICO", "EN_REPARACION"],
    ["EN_DIAGNOSTICO", "REQUIRE_QUOTE", "TECNICO", "ESPERANDO_APROBACION"],
    ["EN_DIAGNOSTICO", "NO_SOLUTION", "TECNICO", "LISTO_PARA_ENTREGA"],
    ["ESPERANDO_APROBACION", "APPROVE_QUOTE", "CLIENTE", "EN_REPARACION"],
    ["ESPERANDO_APROBACION", "REJECT_QUOTE", "CLIENTE", "LISTO_PARA_ENTREGA"],
    ["EN_REPARACION", "FINISH_WORK", "TECNICO", "LISTO_PARA_ENTREGA"],
    [
      "REINGRESO_GARANTIA_SERV",
      "SOLVED_NO_COST",
      "TECNICO",
      "LISTO_PARA_ENTREGA",
    ],
    [
      "REINGRESO_GARANTIA_SERV",
      "SOLVED_NO_COST",
      "ADMIN",
      "LISTO_PARA_ENTREGA",
    ],
    [
      "REINGRESO_GARANTIA_SERV",
      "REQUIRE_PARTS",
      "TECNICO",
      "ESPERANDO_APROBACION",
    ],
    [
      "REINGRESO_GARANTIA_SERV",
      "REQUIRE_PARTS",
      "ADMIN",
      "ESPERANDO_APROBACION",
    ],
    ["LISTO_PARA_ENTREGA", "DELIVER", "ADMIN", "ENTREGADO"],
  ] as const)("%s --%s (%s)--> %s", (from, action, actor, to) => {
    expect(resolveTransition(from, action, actor)).toEqual({ ok: true, to });
  });
});

describe("cuadro de estados — camino 2: garantía", () => {
  it.each([
    ["INGRESADO_GARANTIA", "WARRANTY_VALID", "ADMIN", "EVALUACION_GARANTIA"],
    ["INGRESADO_GARANTIA", "WARRANTY_EXPIRED", "ADMIN", "EN_DIAGNOSTICO"],
    [
      "EVALUACION_GARANTIA",
      "CLASSIFY_MISUSE",
      "TECNICO",
      "DERIVADO_A_SERVICIO",
    ],
    [
      "EVALUACION_GARANTIA",
      "CLASSIFY_SOFTWARE",
      "TECNICO",
      "DERIVADO_A_SERVICIO",
    ],
    [
      "EVALUACION_GARANTIA",
      "CLASSIFY_FACTORY_DEFECT",
      "TECNICO",
      "ENVIADO_A_STA",
    ],
    [
      "DERIVADO_A_SERVICIO",
      "CONTINUE_TO_DIAGNOSIS",
      "TECNICO",
      "EN_DIAGNOSTICO",
    ],
    [
      "ENVIADO_A_STA",
      "STA_WARRANTY_APPROVED",
      "ADMIN",
      "LISTO_ENTREGA_GARANTIA",
    ],
    ["ENVIADO_A_STA", "STA_USER_FAULT", "ADMIN", "LISTO_ENTREGA_GARANTIA"],
    ["ENVIADO_A_STA", "STA_EXTERNAL_QUOTE", "ADMIN", "ESPERANDO_APROB_STA"],
    ["ENVIADO_A_STA", "STA_CREDIT_NOTE", "ADMIN", "CERRADO_NOTA_CREDITO"],
    [
      "ESPERANDO_APROB_STA",
      "APPROVE_QUOTE",
      "CLIENTE",
      "LISTO_ENTREGA_GARANTIA",
    ],
    [
      "ESPERANDO_APROB_STA",
      "REJECT_QUOTE",
      "CLIENTE",
      "LISTO_ENTREGA_GARANTIA",
    ],
    ["LISTO_ENTREGA_GARANTIA", "DELIVER", "ADMIN", "ENTREGADO"],
  ] as const)("%s --%s (%s)--> %s", (from, action, actor, to) => {
    expect(resolveTransition(from, action, actor)).toEqual({ ok: true, to });
  });
});

describe("transiciones rechazadas", () => {
  it("rechaza una acción que no existe desde el estado actual", () => {
    expect(resolveTransition("INGRESADO", "DELIVER", "ADMIN")).toEqual({
      ok: false,
      reason: "INVALID_TRANSITION",
    });
    expect(
      resolveTransition("EN_REPARACION", "REQUIRE_QUOTE", "TECNICO"),
    ).toEqual({ ok: false, reason: "INVALID_TRANSITION" });
  });

  it("rechaza una acción válida si la ejecuta otro responsable", () => {
    // Solo el cliente aprueba o rechaza la cotización.
    expect(
      resolveTransition("ESPERANDO_APROBACION", "APPROVE_QUOTE", "ADMIN"),
    ).toEqual({ ok: false, reason: "FORBIDDEN_ACTOR" });
    // Solo el administrador entrega.
    expect(
      resolveTransition("LISTO_PARA_ENTREGA", "DELIVER", "TECNICO"),
    ).toEqual({ ok: false, reason: "FORBIDDEN_ACTOR" });
    // El técnico no registra la respuesta de la marca.
    expect(
      resolveTransition("ENVIADO_A_STA", "STA_CREDIT_NOTE", "TECNICO"),
    ).toEqual({ ok: false, reason: "FORBIDDEN_ACTOR" });
  });

  it.each(["ENTREGADO", "CERRADO_NOTA_CREDITO"] as const)(
    "%s es final: no admite ninguna transición",
    (status) => {
      for (const actor of ["ADMIN", "TECNICO", "CLIENTE"] as const) {
        expect(getAvailableActions(status, actor)).toEqual([]);
      }
    },
  );
});

describe("getAvailableActions", () => {
  it("en EN_DIAGNOSTICO el técnico solo ve las tres opciones del cuadro (HU-14)", () => {
    expect(
      getAvailableActions("EN_DIAGNOSTICO", "TECNICO").map((t) => t.action),
    ).toEqual(["DIRECT_SERVICE", "REQUIRE_QUOTE", "NO_SOLUTION"]);
  });

  it("en EN_REPARACION el técnico solo ve 'Trabajo terminado' (HU-14)", () => {
    expect(
      getAvailableActions("EN_REPARACION", "TECNICO").map((t) => t.action),
    ).toEqual(["FINISH_WORK"]);
  });

  it("en EVALUACION_GARANTIA el técnico solo ve las tres causas (HU-17)", () => {
    expect(
      getAvailableActions("EVALUACION_GARANTIA", "TECNICO").map(
        (t) => t.action,
      ),
    ).toEqual([
      "CLASSIFY_MISUSE",
      "CLASSIFY_SOFTWARE",
      "CLASSIFY_FACTORY_DEFECT",
    ]);
  });

  it("el administrador no ve las acciones del técnico", () => {
    expect(getAvailableActions("EN_DIAGNOSTICO", "ADMIN")).toEqual([]);
  });
});

describe("integridad del cuadro", () => {
  it("cada transición parte y llega a un estado existente", () => {
    const statuses = new Set<string>(Object.values(OrderStatus));
    for (const transition of TRANSITIONS) {
      expect(statuses.has(transition.from)).toBe(true);
      expect(statuses.has(transition.to)).toBe(true);
    }
  });

  it("no hay dos transiciones con el mismo estado de origen y la misma acción", () => {
    const keys = TRANSITIONS.map((t) => `${t.from}:${t.action}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("todo estado no final tiene al menos una salida", () => {
    for (const status of Object.values(OrderStatus)) {
      const outgoing = TRANSITIONS.filter((t) => t.from === status);
      expect(outgoing.length > 0).toBe(isActiveStatus(status));
    }
  });
});

describe("actorForRole", () => {
  it("mapea los roles del personal al responsable del cuadro", () => {
    expect(actorForRole("ADMIN_GENERAL")).toBe("ADMIN");
    expect(actorForRole("ADMIN_SUCURSAL")).toBe("ADMIN");
    expect(actorForRole("TECNICO")).toBe("TECNICO");
  });

  it("la cuenta DEMO no es responsable de ninguna transición", () => {
    expect(actorForRole("DEMO")).toBeNull();
  });
});

describe("isActiveStatus", () => {
  it("una orden está activa mientras no se entregue ni se cierre con nota de crédito", () => {
    expect(isActiveStatus("EN_REPARACION")).toBe(true);
    expect(isActiveStatus("LISTO_PARA_ENTREGA")).toBe(true);
    expect(isActiveStatus("ENTREGADO")).toBe(false);
    expect(isActiveStatus("CERRADO_NOTA_CREDITO")).toBe(false);
  });
});

describe("texto obligatorio (HU-14, criterio 3; HU-17, criterio 4)", () => {
  it.each([
    ["EN_DIAGNOSTICO", "NO_SOLUTION", "Escribe el diagnóstico."],
    ["EN_REPARACION", "FINISH_WORK", "Escribe el trabajo realizado."],
    [
      "REINGRESO_GARANTIA_SERV",
      "SOLVED_NO_COST",
      "Escribe el trabajo realizado.",
    ],
    [
      "EVALUACION_GARANTIA",
      "CLASSIFY_MISUSE",
      "Escribe el motivo de la clasificación.",
    ],
    [
      "EVALUACION_GARANTIA",
      "CLASSIFY_SOFTWARE",
      "Escribe el motivo de la clasificación.",
    ],
    [
      "EVALUACION_GARANTIA",
      "CLASSIFY_FACTORY_DEFECT",
      "Escribe el motivo de la clasificación.",
    ],
  ] as const)("%s → %s exige texto", (from, action, error) => {
    expect(transitionDetail(from, action)?.error).toBe(error);
  });

  it.each([
    ["EN_DIAGNOSTICO", "DIRECT_SERVICE"],
    ["EN_DIAGNOSTICO", "REQUIRE_QUOTE"],
    ["REINGRESO_GARANTIA_SERV", "REQUIRE_PARTS"],
    ["DERIVADO_A_SERVICIO", "CONTINUE_TO_DIAGNOSIS"],
  ] as const)("%s → %s no exige texto", (from, action) => {
    expect(transitionDetail(from, action)).toBeNull();
  });

  it("no hay texto para una transición que no está en el cuadro", () => {
    expect(transitionDetail("EN_REPARACION", "NO_SOLUTION")).toBeNull();
  });
});

describe("parseTransitionAction", () => {
  it("acepta las acciones del cuadro y rechaza cualquier otro texto", () => {
    expect(parseTransitionAction("FINISH_WORK")).toBe("FINISH_WORK");
    expect(parseTransitionAction("DELETE_ORDER")).toBeNull();
    expect(parseTransitionAction("")).toBeNull();
  });
});

describe("targetStatusesFor (columnas del tablero del técnico)", () => {
  it("el técnico solo lleva órdenes a los estados donde actúa según el cuadro", () => {
    expect([...targetStatusesFor("TECNICO")].sort()).toEqual(
      [
        "DERIVADO_A_SERVICIO",
        "EN_DIAGNOSTICO",
        "EN_REPARACION",
        "ENVIADO_A_STA",
        "ESPERANDO_APROBACION",
        "LISTO_PARA_ENTREGA",
      ].sort(),
    );
  });
});

describe("causa de la falla en garantía (HU-17)", () => {
  it("las etiquetas del detalle son las mismas opciones que elige el técnico", () => {
    const labels = getAvailableActions("EVALUACION_GARANTIA", "TECNICO").map(
      (t) => t.label,
    );
    expect(labels).toEqual(Object.values(WARRANTY_CAUSE_LABELS));
  });
});

describe("respuesta de la marca (HU-19)", () => {
  it("las etiquetas de la resolución son las opciones del cuadro", () => {
    const labels = new Map(
      getAvailableActions("ENVIADO_A_STA", "ADMIN").map((t) => [
        t.action,
        t.label,
      ]),
    );
    expect(labels.get("STA_WARRANTY_APPROVED")).toBe(
      STA_RESOLUTION_LABELS.WARRANTY_APPROVED,
    );
    expect(labels.get("STA_USER_FAULT")).toBe(STA_RESOLUTION_LABELS.USER_FAULT);
  });
});
