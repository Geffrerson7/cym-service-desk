import { describe, expect, it } from "vitest";

import type { OrderStatus } from "@/generated/prisma/enums";
import { isValidRuc } from "@/lib/customer-document";
import { publicStatusOf } from "@/lib/order-status";

import { newOrderDraftSchema } from "@/lib/schemas/order-draft";

import { buildDemoPlan, DEMO_TARIFFS, rucWithCheckDigit } from "./demo-data";

// Lunes 7 de diciembre de 2026, 10:00 en Lima.
const NOW = new Date("2026-12-07T15:00:00Z");
const plan = buildDemoPlan(NOW);

const ALL_STATUSES: OrderStatus[] = [
  "INGRESADO",
  "EN_DIAGNOSTICO",
  "ESPERANDO_APROBACION",
  "EN_REPARACION",
  "REINGRESO_GARANTIA_SERV",
  "LISTO_PARA_ENTREGA",
  "INGRESADO_GARANTIA",
  "EVALUACION_GARANTIA",
  "DERIVADO_A_SERVICIO",
  "ENVIADO_A_STA",
  "ESPERANDO_APROB_STA",
  "LISTO_ENTREGA_GARANTIA",
  "CERRADO_NOTA_CREDITO",
  "ENTREGADO",
];

const FINAL: ReadonlySet<OrderStatus> = new Set([
  "ENTREGADO",
  "CERRADO_NOTA_CREDITO",
]);

function order(key: string) {
  const found = plan.orders.find((candidate) => candidate.key === key);
  if (!found) throw new Error(`No existe la orden demo ${key}`);
  return found;
}

describe("plan demo: cobertura (skill demo-mode)", () => {
  it("tiene órdenes en todos los estados del cuadro", () => {
    const statuses = new Set(plan.orders.map((candidate) => candidate.status));
    for (const status of ALL_STATUSES) expect(statuses).toContain(status);
  });

  it("tiene varias sucursales, garantías vigentes y vencidas y un reingreso", () => {
    expect(plan.branches).toHaveLength(3);
    const reentry = order("reingreso");
    expect(reentry.originalOrderKey).toBe("original");
    expect(reentry.isPriority).toBe(true);
    expect(order("garantiaVencida").purchaseDate).not.toBeNull();
    expect(order("garantiaIngresada").type).toBe("WARRANTY");
  });

  it("muestra lo que el panel de Inicio necesita", () => {
    const paidToday = plan.orders.filter(
      (candidate) =>
        candidate.delivery &&
        NOW.getTime() - candidate.delivery.deliveredAt.getTime() <
          12 * 60 * 60 * 1000,
    );
    expect(paidToday.length).toBeGreaterThan(0);
    // Cobros repartidos en las últimas 8 semanas.
    const weeks = new Set(
      plan.orders
        .filter((candidate) => candidate.delivery)
        .map((candidate) =>
          Math.floor(
            (NOW.getTime() - (candidate.delivery?.deliveredAt.getTime() ?? 0)) /
              (7 * 24 * 60 * 60 * 1000),
          ),
        ),
    );
    expect(weeks.size).toBeGreaterThanOrEqual(6);
    // Una orden estancada (más de 3 días sin cambiar de estado).
    expect(order("estancada").status).toBe("EN_DIAGNOSTICO");
  });
});

describe("plan demo: datos claramente ficticios", () => {
  it("los DNI son de 8 dígitos de la serie 1000000x y los RUC son válidos", () => {
    for (const customer of plan.customers) {
      if (customer.documentType === "DNI") {
        expect(customer.documentNumber).toMatch(/^100000\d\d$/);
      } else {
        expect(isValidRuc(customer.documentNumber)).toBe(true);
      }
      expect(customer.whatsapp).toMatch(/^9001000\d\d$/);
      if (customer.email) expect(customer.email).toMatch(/@example\.com$/);
    }
  });

  it("calcula el dígito verificador del RUC", () => {
    expect(isValidRuc(rucWithCheckDigit("2060000001"))).toBe(true);
  });

  it("el personal usa correos @example.com únicos", () => {
    const emails = plan.staff.map((member) => member.email);
    expect(new Set(emails).size).toBe(emails.length);
    for (const email of emails) expect(email).toMatch(/^[a-z.]+@example\.com$/);
  });
});

describe("plan demo: coherencia con las reglas de la aplicación", () => {
  it("numera cada sucursal sin saltos y deja el contador en el último", () => {
    const numbers = plan.orders.map((candidate) => candidate.number);
    expect(new Set(numbers).size).toBe(numbers.length);
    for (const branch of plan.branches) {
      const own = plan.orders
        .filter((candidate) => candidate.originBranchKey === branch.key)
        .map((candidate) => candidate.number)
        .sort();
      expect(own.at(-1)).toBe(
        `${branch.prefix}-${String(branch.orderCounter).padStart(6, "0")}`,
      );
      expect(own).toHaveLength(branch.orderCounter);
    }
  });

  it.each(plan.orders.map((candidate) => [candidate.key, candidate] as const))(
    "%s: el historial termina en su estado y nada ocurre en el futuro",
    (_key, candidate) => {
      expect(candidate.events[0]?.type).toBe("CREATED");
      const times = candidate.events.map((event) => event.createdAt.getTime());
      expect([...times].sort((a, b) => a - b)).toEqual(times);
      expect(times.at(-1)).toBeLessThanOrEqual(NOW.getTime());
      expect(times[0]).toBe(candidate.receivedAt.getTime());
      const lastStatus = candidate.events
        .filter((event) => event.toStatus !== null)
        .at(-1)?.toStatus;
      expect(lastStatus).toBe(candidate.status);
      for (const event of candidate.events) {
        expect(event.detail).not.toContain("{");
      }
    },
  );

  it.each(plan.orders.map((candidate) => [candidate.key, candidate] as const))(
    "%s: su técnico es activo y de la sucursal donde está la orden",
    (_key, candidate) => {
      if (!candidate.technicianKey) return;
      const technician = plan.staff.find(
        (member) => member.key === candidate.technicianKey,
      );
      expect(technician?.role).toBe("TECNICO");
      expect(technician?.isActive).toBe(true);
      expect(technician?.branchKey).toBe(candidate.branchKey);
    },
  );

  it("el técnico inactivo no tiene órdenes activas", () => {
    const inactive = plan.staff.filter((member) => !member.isActive);
    expect(inactive.length).toBeGreaterThan(0);
    for (const member of inactive) {
      expect(
        plan.orders.some(
          (candidate) =>
            candidate.technicianKey === member.key &&
            !FINAL.has(candidate.status),
        ),
      ).toBe(false);
    }
  });

  it("cobra al entregar con el cálculo de la liquidación", () => {
    const delivered = plan.orders.filter((candidate) => candidate.delivery);
    expect(delivered.length).toBeGreaterThanOrEqual(15);
    for (const candidate of delivered) {
      const delivery = candidate.delivery;
      if (!delivery) continue;
      expect(candidate.status).toBe("ENTREGADO");
      // Con monto se registra el método; con S/ 0, no.
      expect(delivery.method === null).toBe(delivery.paidCents === 0);
    }
    // Cotización rechazada con el diagnóstico exonerado: S/ 0.
    expect(order("exonerada").delivery?.paidCents).toBe(0);
    // Falla de usuario según la marca: solo la gestión.
    expect(order("fallaUsuario").delivery?.paidCents).toBe(
      DEMO_TARIFFS.managementFeeCents,
    );
    // Cotización de la marca aprobada: reparación más gestión.
    expect(order("cotizacionMarcaEntregada").delivery?.paidCents).toBe(
      32000 + DEMO_TARIFFS.managementFeeCents,
    );
    // Reparación ejecutada: lo ejecutado.
    expect(order("original").delivery?.paidCents).toBe(9000 + 11000);
  });

  it("la cotización pendiente tiene opciones con una recomendada", () => {
    const pending = order("cotizacionPendiente");
    expect(pending.status).toBe("ESPERANDO_APROBACION");
    expect(pending.quote?.response).toBe("PENDING");
    const part = pending.quote?.items.find((item) => item.type === "PART");
    expect(part?.options).toHaveLength(2);
    expect(part?.options.filter((option) => option.isRecommended)).toHaveLength(
      1,
    );
  });

  it("la cotización aprobada marca la opción elegida por el cliente", () => {
    const approved = order("reparacionAprobada");
    const part = approved.quote?.items.find((item) => item.type === "PART");
    expect(part?.options[0]?.isSelected).toBe(true);
    expect(part?.options[0]?.isRecommended).toBe(false);
  });

  it("la transferida conserva su número de origen", () => {
    const moved = order("transferida");
    expect(moved.number.startsWith("NOR-")).toBe(true);
    expect(moved.branchKey).toBe("CEN");
    expect(moved.events.some((event) => event.type === "TRANSFERRED")).toBe(
      true,
    );
  });

  it("la consulta pública muestra estados en lenguaje sencillo", () => {
    expect(publicStatusOf(order("cotizacionPendiente").status)).toBe(
      "WAITING_APPROVAL",
    );
    expect(publicStatusOf(order("esperandoMarca").status)).toBe(
      "WAITING_APPROVAL",
    );
  });
});

describe("plan demo: borradores de orden (pestaña Borradores)", () => {
  it("tiene borradores válidos, vigentes y de administradores de su sucursal", () => {
    expect(plan.formDrafts.length).toBeGreaterThan(0);
    for (const draft of plan.formDrafts) {
      expect(newOrderDraftSchema.safeParse(draft.values).success).toBe(true);
      const age = NOW.getTime() - draft.updatedAt.getTime();
      expect(age).toBeGreaterThanOrEqual(0);
      expect(age).toBeLessThan(7 * 24 * 60 * 60 * 1000);
      const author = plan.staff.find(
        (member) => member.key === draft.createdByKey,
      );
      expect(author?.role).toBe("ADMIN_SUCURSAL");
      expect(author?.branchKey).toBe(draft.branchKey);
    }
  });
});
