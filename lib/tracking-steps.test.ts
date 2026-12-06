import { describe, expect, it } from "vitest";

import { trackingSteps } from "@/lib/tracking-steps";

const base = {
  status: "IN_PROCESS" as const,
  receivedOn: "03/12/2026",
  statusNote: null,
  quoteResponse: null,
  quotePreparing: false,
};

/** "Clave:estado" de cada paso, para comparar de un vistazo. */
function summary(input: Parameters<typeof trackingSteps>[0]) {
  return trackingSteps(input).map((step) => `${step.key}:${step.state}`);
}

describe("trackingSteps", () => {
  it("en proceso sin cotización: recibido, en proceso, listo y entregado", () => {
    expect(summary(base)).toEqual([
      "RECEIVED:done",
      "IN_PROCESS:current",
      "READY:upcoming",
      "DELIVERED:upcoming",
    ]);
    const [received, inProcess] = trackingSteps(base);
    expect(received?.note).toBe("Ingresó el 03/12/2026.");
    expect(inProcess?.note).toBe("Estamos revisando tu equipo.");
  });

  it("usa la nota del estado, como el envío a la marca", () => {
    const steps = trackingSteps({
      ...base,
      statusNote:
        "Tu equipo está en el Servicio Técnico Autorizado de la marca.",
    });
    expect(steps[1]?.note).toBe(
      "Tu equipo está en el Servicio Técnico Autorizado de la marca.",
    );
  });

  it("esperando aprobación agrega el paso de la cotización como actual", () => {
    const steps = trackingSteps({
      ...base,
      status: "WAITING_APPROVAL",
      quoteResponse: "PENDING",
    });
    expect(steps.map((s) => `${s.key}:${s.state}`)).toEqual([
      "RECEIVED:done",
      "QUOTE:current",
      "IN_PROCESS:upcoming",
      "READY:upcoming",
      "DELIVERED:upcoming",
    ]);
    expect(steps[1]).toMatchObject({
      label: "Esperando tu aprobación",
      note: "Revisamos tu equipo. Revisa la cotización y respóndenos.",
    });
  });

  it("con la cotización de la marca, el paso lo dice (HU-28)", () => {
    const pending = trackingSteps({
      ...base,
      status: "WAITING_APPROVAL",
      quoteResponse: "PENDING",
      quoteFromBrand: true,
    });
    expect(pending[1]).toMatchObject({
      key: "QUOTE",
      state: "current",
      note: "La marca revisó tu equipo. Revisa su cotización y respóndenos.",
    });

    // Rechazada: no hay reparación y queda listo para recojo.
    expect(
      summary({
        ...base,
        status: "READY",
        quoteResponse: "REJECTED",
        quoteFromBrand: true,
      }),
    ).toEqual([
      "RECEIVED:done",
      "QUOTE:done",
      "READY:current",
      "DELIVERED:upcoming",
    ]);
  });

  it("sin cotización registrada avisa que se está preparando", () => {
    const steps = trackingSteps({
      ...base,
      status: "WAITING_APPROVAL",
      quotePreparing: true,
    });
    expect(steps[1]?.note).toBe(
      "Revisamos tu equipo y estamos preparando la cotización.",
    );
  });

  it("con la cotización aprobada sigue en proceso: reparando", () => {
    const steps = trackingSteps({ ...base, quoteResponse: "APPROVED" });
    expect(steps.map((s) => `${s.key}:${s.state}`)).toEqual([
      "RECEIVED:done",
      "QUOTE:done",
      "IN_PROCESS:current",
      "READY:upcoming",
      "DELIVERED:upcoming",
    ]);
    expect(steps[1]?.label).toBe("Cotización aprobada");
    expect(steps[2]?.note).toBe("Estamos reparando tu equipo.");
  });

  it("con la cotización rechazada salta la reparación y queda listo", () => {
    const steps = trackingSteps({
      ...base,
      status: "READY",
      quoteResponse: "REJECTED",
    });
    expect(steps.map((s) => `${s.key}:${s.state}`)).toEqual([
      "RECEIVED:done",
      "QUOTE:done",
      "READY:current",
      "DELIVERED:upcoming",
    ]);
    expect(steps[1]?.label).toBe("Cotización rechazada");
    expect(steps[2]).toMatchObject({
      label: "Listo para recojo",
      note: "Puedes recogerlo en la sucursal.",
      check: true,
    });
  });

  it("entregado: todo cumplido y el último paso cierra en el check", () => {
    const steps = trackingSteps({ ...base, status: "DELIVERED" });
    expect(steps.map((s) => s.state)).toEqual([
      "done",
      "done",
      "done",
      "current",
    ]);
    expect(steps.filter((s) => s.check).map((s) => s.key)).toEqual([
      "READY",
      "DELIVERED",
    ]);
  });

  it("con nota de crédito termina ahí, sin recojo ni entrega", () => {
    expect(summary({ ...base, status: "CREDIT_NOTE" })).toEqual([
      "RECEIVED:done",
      "IN_PROCESS:done",
      "CREDIT_NOTE:current",
    ]);
  });

  it("con nota de crédito indica acercarse a la sucursal (HU-29)", () => {
    const last = trackingSteps({ ...base, status: "CREDIT_NOTE" }).at(-1);
    expect(last).toMatchObject({
      key: "CREDIT_NOTE",
      label: "Cerrado con nota de crédito",
      check: true,
    });
    expect(last?.note).toContain("Acércate a la sucursal");
  });

  it("los pasos pendientes no llevan check ni nota", () => {
    for (const step of trackingSteps(base).slice(2)) {
      expect(step).toMatchObject({ check: false, note: null });
    }
  });
});
