import { describe, expect, it } from "vitest";

import {
  clearsSettlement,
  previousStatus,
  revertCleanup,
  revertEffect,
  SETTLEMENT_REVERT_EFFECT,
} from "@/services/status-revert";

describe("previousStatus (deshacer el último cambio de estado)", () => {
  it("vuelve al estado inmediatamente anterior", () => {
    expect(
      previousStatus(
        [
          { type: "CREATED", toStatus: "INGRESADO" },
          { type: "TECHNICIAN_ASSIGNED", toStatus: null },
          { type: "STATUS_CHANGED", toStatus: "EN_DIAGNOSTICO" },
          { type: "NOTE_ADDED", toStatus: null },
          { type: "STATUS_CHANGED", toStatus: "EN_REPARACION" },
        ],
        "EN_REPARACION",
      ),
    ).toBe("EN_DIAGNOSTICO");
  });

  it("se puede repetir: cada retroceso quita el último cambio", () => {
    const events = [
      { type: "CREATED", toStatus: "INGRESADO" },
      { type: "STATUS_CHANGED", toStatus: "EN_DIAGNOSTICO" },
      { type: "STATUS_CHANGED", toStatus: "EN_REPARACION" },
      { type: "STATUS_REVERTED", toStatus: "EN_DIAGNOSTICO" },
    ] as const;
    expect(previousStatus(events, "EN_DIAGNOSTICO")).toBe("INGRESADO");
  });

  it("después de retroceder y volver a avanzar, deshace el avance nuevo", () => {
    const events = [
      { type: "CREATED", toStatus: "INGRESADO" },
      { type: "STATUS_CHANGED", toStatus: "EN_DIAGNOSTICO" },
      { type: "STATUS_CHANGED", toStatus: "LISTO_PARA_ENTREGA" },
      { type: "STATUS_REVERTED", toStatus: "EN_DIAGNOSTICO" },
      { type: "STATUS_CHANGED", toStatus: "EN_REPARACION" },
    ] as const;
    expect(previousStatus(events, "EN_REPARACION")).toBe("EN_DIAGNOSTICO");
  });

  it("incluye el paso automático de la garantía al registrarla", () => {
    expect(
      previousStatus(
        [
          { type: "CREATED", toStatus: "INGRESADO_GARANTIA" },
          { type: "STATUS_CHANGED", toStatus: "EVALUACION_GARANTIA" },
        ],
        "EVALUACION_GARANTIA",
      ),
    ).toBe("INGRESADO_GARANTIA");
  });

  it("la respuesta de la marca cuenta como cambio de estado (HU-19)", () => {
    expect(
      previousStatus(
        [
          { type: "CREATED", toStatus: "INGRESADO_GARANTIA" },
          { type: "STATUS_CHANGED", toStatus: "EVALUACION_GARANTIA" },
          { type: "STATUS_CHANGED", toStatus: "ENVIADO_A_STA" },
          { type: "STA_SENT", toStatus: null },
          { type: "STA_RESOLVED", toStatus: "LISTO_ENTREGA_GARANTIA" },
        ],
        "LISTO_ENTREGA_GARANTIA",
      ),
    ).toBe("ENVIADO_A_STA");
  });

  it("sin cambios o con un historial que no coincide, no hay nada que deshacer", () => {
    expect(
      previousStatus([{ type: "CREATED", toStatus: "INGRESADO" }], "INGRESADO"),
    ).toBeNull();
    expect(
      previousStatus(
        [
          { type: "CREATED", toStatus: "INGRESADO" },
          { type: "STATUS_CHANGED", toStatus: "EN_DIAGNOSTICO" },
        ],
        "EN_REPARACION",
      ),
    ).toBeNull();
  });
});

describe("revertCleanup", () => {
  it("limpia los datos del paso que se deshace según el estado al que vuelve", () => {
    expect(revertCleanup("INGRESADO").data).toEqual({ technicianId: null });
    expect(revertCleanup("INGRESADO_GARANTIA").data).toEqual({
      purchaseReceipt: null,
      purchaseDate: null,
      warrantyMonths: null,
      warrantyException: false,
    });
    expect(revertCleanup("EVALUACION_GARANTIA").data).toEqual({
      warrantyCause: null,
      warrantyCauseReason: null,
      staName: null,
      staSentAt: null,
    });
    expect(revertCleanup("ENVIADO_A_STA").data).toEqual({
      staResolution: null,
      staReturnedAt: null,
      staQuoteAmount: null,
      staQuoteResponse: null,
      staQuoteRespondedAt: null,
    });
    // HU-28: al deshacer la respuesta del cliente, vuelve a quedar pendiente.
    expect(revertCleanup("ESPERANDO_APROB_STA").data).toEqual({
      staQuoteResponse: "PENDING",
      staQuoteRespondedAt: null,
    });
    expect(revertCleanup("EN_DIAGNOSTICO")).toEqual({ data: {}, effect: null });
  });
});

describe("deshacer el paso a Listo para entrega (HU-31)", () => {
  it("borra la liquidación y lo dice en el efecto", () => {
    expect(clearsSettlement("LISTO_PARA_ENTREGA")).toBe(true);
    expect(revertEffect("LISTO_PARA_ENTREGA", "EN_REPARACION")).toBe(
      SETTLEMENT_REVERT_EFFECT,
    );
  });

  it("desde otros estados no toca la liquidación", () => {
    expect(clearsSettlement("EN_DIAGNOSTICO")).toBe(false);
    expect(revertEffect("EN_DIAGNOSTICO", "INGRESADO")).toBe(
      "Se quita el técnico asignado.",
    );
    expect(revertEffect("EN_REPARACION", "EN_DIAGNOSTICO")).toBeNull();
  });
});
