// Datos ficticios de la demo (skill demo-mode): un plan puro, sin base de
// datos, que prisma/seed-demo.ts guarda en una transacción. Separado para
// poder probarlo (prisma/demo-data.test.ts).
//
// Nada es real: sucursales, personas, DNI (10000001…), RUC, teléfonos
// (9000…) y correos (@example.com) son inventados. Las fechas se calculan
// desde `now`, para que los paneles de Inicio siempre tengan movimiento.
// Los cobros salen de services/settlement.ts, igual que en la aplicación.

import type {
  Accessory,
  CreditNoteType,
  CustomerDocumentType,
  OrderEventType,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PhysicalCondition,
  QuoteItemType,
  QuoteResponse,
  Role,
  SettlementItemType,
  StaResolution,
  WarrantyCause,
} from "../generated/prisma/enums";
import { centsToDecimalString, formatPEN } from "../lib/money";
import { formatOrderNumber } from "../lib/order-number";
import { PAYMENT_METHOD_LABELS } from "../lib/order-labels";
import {
  calculateSettlement,
  resolveOrderTariffs,
  SETTLEMENT_CASE_LABELS,
  settlementCaseFor,
} from "../services/settlement";
import type { EquipmentTypeName } from "./seed-base";

// ── Tipos del plan ─────────────────────────────────────────────

export type DemoBranchKey = "CEN" | "NOR" | "SUR";

export type DemoBranch = {
  key: DemoBranchKey;
  name: string;
  prefix: DemoBranchKey;
  address: string;
  whatsapp: string;
  openingSchedule: { day: number; opens: string; closes: string }[];
  /** Último correlativo emitido (lo calcula el plan). */
  orderCounter: number;
};

export type DemoStaff = {
  key: string;
  name: string;
  email: string;
  role: Role;
  branchKey: DemoBranchKey | null;
  isActive: boolean;
};

export type DemoCustomer = {
  key: string;
  documentType: CustomerDocumentType;
  documentNumber: string;
  name: string;
  whatsapp: string;
  email: string | null;
};

export type DemoEvent = {
  type: OrderEventType;
  /** null = el cliente desde la consulta pública. */
  actorKey: string | null;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus | null;
  detail: string;
  fromBranchKey: DemoBranchKey | null;
  toBranchKey: DemoBranchKey | null;
  createdAt: Date;
};

export type DemoQuote = {
  createdByKey: string;
  partsOnly: boolean;
  response: QuoteResponse;
  respondedAt: Date | null;
  createdAt: Date;
  items: {
    type: QuoteItemType;
    description: string;
    options: {
      description: string | null;
      priceCents: number;
      isRecommended: boolean;
      isSelected: boolean;
    }[];
  }[];
};

export type DemoSettlementItem = {
  type: SettlementItemType;
  description: string;
  priceCents: number;
  createdByKey: string;
  createdAt: Date;
};

export type DemoOrder = {
  key: string;
  number: string;
  type: OrderType;
  status: OrderStatus;
  receivedAt: Date;
  /** Sucursal donde está ahora (cambia al transferir). */
  branchKey: DemoBranchKey;
  /** Sucursal que emitió el número (no cambia al transferir). */
  originBranchKey: DemoBranchKey;
  customerKey: string;
  technicianKey: string | null;
  createdByKey: string;
  equipmentType: EquipmentTypeName;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  reportedFault: string;
  accessories: Accessory[];
  accessoriesOther: string | null;
  physicalConditions: PhysicalCondition[];
  physicalNotes: string | null;
  originalOrderKey: string | null;
  isPriority: boolean;
  purchaseReceipt: string | null;
  purchaseDate: Date | null;
  warrantyMonths: number | null;
  warrantyCause: WarrantyCause | null;
  warrantyCauseReason: string | null;
  staName: string | null;
  staSentAt: Date | null;
  staResolution: StaResolution | null;
  staReturnedAt: Date | null;
  staQuoteCents: number | null;
  staQuoteResponse: QuoteResponse | null;
  staQuoteRespondedAt: Date | null;
  creditNoteType: CreditNoteType | null;
  creditNoteProduct: string | null;
  diagnosisFeeOverrideCents: number | null;
  managementFeeOverrideCents: number | null;
  delivery: {
    deliveredAt: Date;
    paidCents: number;
    method: PaymentMethod | null;
    paidBranchKey: DemoBranchKey;
    takenByKey: string;
  } | null;
  events: DemoEvent[];
  quote: DemoQuote | null;
  settlementItems: DemoSettlementItem[];
};

export type DemoPlan = {
  tariffs: {
    minDiagnosisFeeCents: number;
    managementFeeCents: number;
    serviceWarrantyDays: number;
  };
  branches: DemoBranch[];
  staff: DemoStaff[];
  customers: DemoCustomer[];
  orders: DemoOrder[];
  tariffsChange: { actorKey: string; detail: string; createdAt: Date };
  /** Borradores del formulario de orden nueva (pestaña Órdenes › Borradores). */
  formDrafts: DemoFormDraft[];
};

/** Borrador de orden nueva a medias (sin fotos, sin número). */
export type DemoFormDraft = {
  key: string;
  branchKey: DemoBranchKey;
  createdByKey: string;
  /** Tipo de equipo por nombre; el seed pone su id en los valores. */
  equipmentType: EquipmentTypeName | null;
  /** Valores del formulario, en el formato de lib/schemas/order-draft.ts. */
  values: Record<string, string | boolean | string[]>;
  customerName: string | null;
  documentNumber: string | null;
  equipment: string | null;
  updatedAt: Date;
};

// ── Datos fijos ────────────────────────────────────────────────

export const DEMO_TARIFFS = {
  minDiagnosisFeeCents: 3500,
  managementFeeCents: 5000,
  serviceWarrantyDays: 60,
} as const;

/** Lunes a viernes de 9:00 a 19:00 y sábado de 9:00 a 13:00. */
const SCHEDULE = [
  ...[1, 2, 3, 4, 5].map((day) => ({ day, opens: "09:00", closes: "19:00" })),
  { day: 6, opens: "09:00", closes: "13:00" },
];

const BRANCHES: Omit<DemoBranch, "orderCounter">[] = [
  {
    key: "CEN",
    prefix: "CEN",
    name: "Sucursal Centro (demo)",
    address: "Jr. Ejemplo 101, Centro",
    whatsapp: "900000101",
    openingSchedule: SCHEDULE,
  },
  {
    key: "NOR",
    prefix: "NOR",
    name: "Sucursal Norte (demo)",
    address: "Av. Demostración 202, Zona Norte",
    whatsapp: "900000202",
    openingSchedule: SCHEDULE,
  },
  {
    key: "SUR",
    prefix: "SUR",
    name: "Sucursal Sur (demo)",
    address: "Calle Ficticia 303, Zona Sur",
    whatsapp: "900000303",
    openingSchedule: SCHEDULE,
  },
];

const STAFF: DemoStaff[] = [
  staff("gerencia", "Gerencia (demo)", "ADMIN_GENERAL", null),
  staff("adminCEN", "Lucía Paredes", "ADMIN_SUCURSAL", "CEN"),
  staff("techCEN1", "Marco Salazar", "TECNICO", "CEN"),
  staff("techCEN2", "Diana Huamán", "TECNICO", "CEN"),
  staff("adminNOR", "Jorge Castillo", "ADMIN_SUCURSAL", "NOR"),
  staff("techNOR1", "Rosa Villanueva", "TECNICO", "NOR"),
  staff("techNOR2", "Pedro Quispe", "TECNICO", "NOR"),
  staff("adminSUR", "Carmen Rojas", "ADMIN_SUCURSAL", "SUR"),
  staff("techSUR1", "Luis Mendoza", "TECNICO", "SUR"),
  // Técnico dado de baja: aparece en Personal como inactivo, sin órdenes activas.
  { ...staff("techSUR2", "Raúl Torres", "TECNICO", "SUR"), isActive: false },
];

function staff(
  key: string,
  name: string,
  role: Role,
  branchKey: DemoBranchKey | null,
): DemoStaff {
  const slug = name
    .normalize("NFD")
    .replace(/[̀-ͯ()]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ".");
  return {
    key,
    name,
    email: `${slug}@example.com`,
    role,
    branchKey,
    isActive: true,
  };
}

/** Dígito verificador del RUC (módulo 11, el mismo de lib/customer-document.ts). */
export function rucWithCheckDigit(first10: string): string {
  const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const sum = weights.reduce(
    (total, weight, index) => total + weight * Number(first10[index]),
    0,
  );
  return `${first10}${(11 - (sum % 11)) % 10}`;
}

const CUSTOMERS: DemoCustomer[] = [
  person("c1", "Andrea Flores Medina", true),
  person("c2", "Carlos Ramírez Soto", false),
  person("c3", "Valeria Gutiérrez Paz", true),
  person("c4", "Miguel Chávez León", false),
  person("c5", "Sofía Herrera Díaz", true),
  person("c6", "Javier Morales Vega", false),
  person("c7", "Paola Sánchez Ruiz", false),
  person("c8", "Renato Vargas Lima", true),
  person("c9", "Gabriela Ortiz Campos", false),
  person("c10", "Daniel Navarro Pinto", false),
  person("c11", "Fiorella Castro Núñez", true),
  person("c12", "Hugo Delgado Ríos", false),
  {
    key: "e1",
    documentType: "RUC",
    documentNumber: rucWithCheckDigit("2060000001"),
    name: "Estudio Contable Ejemplo S.A.C.",
    whatsapp: "900100013",
    email: "contacto@example.com",
  },
  {
    key: "e2",
    documentType: "RUC",
    documentNumber: rucWithCheckDigit("2060000002"),
    name: "Colegio Demostración E.I.R.L.",
    whatsapp: "900100014",
    email: null,
  },
];

function person(key: string, name: string, withEmail: boolean): DemoCustomer {
  const index = Number(key.slice(1));
  const first = name.split(" ")[0]?.toLowerCase() ?? "cliente";
  return {
    key,
    documentType: "DNI",
    // 10000001, 10000002…: claramente ficticios.
    documentNumber: String(10_000_000 + index),
    name,
    whatsapp: `9001000${String(index).padStart(2, "0")}`,
    email: withEmail ? `${first}${index}@example.com` : null,
  };
}

// ── Construcción de cada orden ─────────────────────────────────

const MS_PER_HOUR = 60 * 60 * 1000;

type Clock = (days: number, hours?: number) => Date;

type QuoteLineInput =
  | { type: "SERVICE"; description: string; priceCents: number }
  | {
      type: "PART";
      description: string;
      options: { description: string | null; priceCents: number }[];
      /** Índice de la opción recomendada (0 si hay una sola). */
      recommended?: number;
    };

type OrderInput = {
  key: string;
  branch: DemoBranchKey;
  customer: string;
  createdBy: string;
  receivedAt: Date;
  type?: OrderType;
  equipmentType: EquipmentTypeName;
  brand?: string;
  model?: string;
  serialNumber?: string;
  fault: string;
  accessories?: Accessory[];
  conditions?: PhysicalCondition[];
  physicalNotes?: string;
  warranty?: { receipt: string; purchaseDate: Date; months: number };
  reentryOf?: DemoOrder;
};

const STAFF_BY_KEY = new Map(STAFF.map((member) => [member.key, member]));

function staffName(key: string): string {
  const member = STAFF_BY_KEY.get(key);
  if (!member) throw new Error(`Personal demo inexistente: ${key}`);
  return member.name;
}

/** Arma una orden paso a paso, con su historial, como lo haría la app. */
class OrderDraft {
  readonly order: DemoOrder;

  constructor(input: OrderInput) {
    const initial: OrderStatus = input.reentryOf
      ? "REINGRESO_GARANTIA_SERV"
      : input.type === "WARRANTY"
        ? "INGRESADO_GARANTIA"
        : "INGRESADO";
    this.order = {
      key: input.key,
      number: "",
      type: input.type ?? "SERVICE",
      status: initial,
      receivedAt: input.receivedAt,
      branchKey: input.branch,
      originBranchKey: input.branch,
      customerKey: input.customer,
      technicianKey: null,
      createdByKey: input.createdBy,
      equipmentType: input.equipmentType,
      brand: input.brand ?? null,
      model: input.model ?? null,
      serialNumber: input.serialNumber ?? null,
      reportedFault: input.fault,
      accessories: input.accessories ?? ["CHARGER"],
      accessoriesOther: null,
      physicalConditions: input.conditions ?? ["GOOD"],
      physicalNotes: input.physicalNotes ?? null,
      originalOrderKey: input.reentryOf?.key ?? null,
      isPriority: Boolean(input.reentryOf),
      purchaseReceipt: input.warranty?.receipt ?? null,
      purchaseDate: input.warranty?.purchaseDate ?? null,
      warrantyMonths: input.warranty?.months ?? null,
      warrantyCause: null,
      warrantyCauseReason: null,
      staName: null,
      staSentAt: null,
      staResolution: null,
      staReturnedAt: null,
      staQuoteCents: null,
      staQuoteResponse: null,
      staQuoteRespondedAt: null,
      creditNoteType: null,
      creditNoteProduct: null,
      diagnosisFeeOverrideCents: null,
      managementFeeOverrideCents: null,
      delivery: null,
      events: [],
      quote: null,
      settlementItems: [],
    };
    this.event({
      type: "CREATED",
      actorKey: input.createdBy,
      toStatus: initial,
      // El número se completa al final (correlativo por sucursal).
      detail: input.reentryOf
        ? `Orden {number} registrada. Reingreso por garantía de servicio de la orden {original}.`
        : "Orden {number} registrada.",
      at: input.receivedAt,
    });
  }

  private event(data: {
    type: OrderEventType;
    actorKey: string | null;
    fromStatus?: OrderStatus;
    toStatus?: OrderStatus;
    detail: string;
    at: Date;
    fromBranchKey?: DemoBranchKey;
    toBranchKey?: DemoBranchKey;
  }) {
    this.order.events.push({
      type: data.type,
      actorKey: data.actorKey,
      fromStatus: data.fromStatus ?? null,
      toStatus: data.toStatus ?? null,
      detail: data.detail,
      fromBranchKey: data.fromBranchKey ?? null,
      toBranchKey: data.toBranchKey ?? null,
      createdAt: data.at,
    });
  }

  /** Cambio de estado (STATUS_CHANGED). */
  move(to: OrderStatus, actorKey: string | null, at: Date, detail: string) {
    this.event({
      type: "STATUS_CHANGED",
      actorKey,
      fromStatus: this.order.status,
      toStatus: to,
      detail,
      at,
    });
    this.order.status = to;
    return this;
  }

  /** Asignar técnico; desde INGRESADO pasa a EN_DIAGNOSTICO. */
  assign(technicianKey: string, adminKey: string, at: Date) {
    this.order.technicianKey = technicianKey;
    this.event({
      type: "TECHNICIAN_ASSIGNED",
      actorKey: adminKey,
      detail: `Técnico asignado: ${staffName(technicianKey)}.`,
      at,
    });
    if (this.order.status === "INGRESADO") {
      this.move(
        "EN_DIAGNOSTICO",
        adminKey,
        plus(at, 0.001),
        "Asignar técnico.",
      );
    }
    return this;
  }

  note(actorKey: string, at: Date, text: string) {
    this.event({ type: "NOTE_ADDED", actorKey, detail: text, at });
    return this;
  }

  /** Transferencia a otra sucursal: conserva número y estado, limpia el técnico. */
  transfer(to: DemoBranchKey, adminKey: string, at: Date, reason: string) {
    this.event({
      type: "TRANSFERRED",
      actorKey: adminKey,
      fromBranchKey: this.order.branchKey,
      toBranchKey: to,
      detail: `Motivo: ${reason}`,
      at,
    });
    this.order.branchKey = to;
    this.order.technicianKey = null;
    return this;
  }

  /** Cotización de la tienda (la registra el administrador). */
  quote(adminKey: string, at: Date, lines: QuoteLineInput[]) {
    const partsOnly = this.order.originalOrderKey !== null;
    this.order.quote = {
      createdByKey: adminKey,
      partsOnly,
      response: "PENDING",
      respondedAt: null,
      createdAt: at,
      items: lines.map((line) =>
        line.type === "SERVICE"
          ? {
              type: "SERVICE",
              description: line.description,
              options: [
                {
                  description: null,
                  priceCents: line.priceCents,
                  isRecommended: true,
                  isSelected: false,
                },
              ],
            }
          : {
              type: "PART",
              description: line.description,
              options: line.options.map((option, index) => ({
                description: option.description,
                priceCents: option.priceCents,
                isRecommended: index === (line.recommended ?? 0),
                isSelected: false,
              })),
            },
      ),
    };
    const summary = lines
      .map((line) =>
        line.type === "SERVICE"
          ? `Servicio: ${line.description} (${formatPEN(line.priceCents)})`
          : `Repuesto: ${line.description} (${line.options
              .map(
                (option) =>
                  `${option.description ?? "opción única"} ${formatPEN(option.priceCents)}`,
              )
              .join(" / ")})`,
      )
      .join("\n");
    this.event({
      type: "QUOTE_CREATED",
      actorKey: adminKey,
      detail: summary,
      at,
    });
    return this;
  }

  /**
   * Respuesta del cliente desde su consulta. `choices` = índice de la opción
   * elegida en cada repuesto con varias opciones, en orden.
   */
  respond(response: "APPROVED" | "REJECTED", at: Date, choices: number[] = []) {
    const quote = this.order.quote;
    if (!quote) throw new Error(`${this.order.key}: no tiene cotización.`);
    quote.response = response;
    quote.respondedAt = at;
    if (response === "APPROVED") {
      let choice = 0;
      for (const item of quote.items) {
        const index =
          item.options.length > 1
            ? (choices[choice++] ??
              item.options.findIndex((option) => option.isRecommended))
            : 0;
        const option = item.options[index];
        if (!option) throw new Error(`${this.order.key}: opción inválida.`);
        option.isSelected = true;
      }
    }
    this.event({
      type: response === "APPROVED" ? "QUOTE_APPROVED" : "QUOTE_REJECTED",
      actorKey: null,
      detail:
        response === "APPROVED"
          ? `El cliente aprobó la cotización. Total: ${formatPEN(this.approvedTotal())}.`
          : "El cliente rechazó la cotización.",
      at,
    });
    return this.move(
      response === "APPROVED" ? "EN_REPARACION" : "LISTO_PARA_ENTREGA",
      null,
      plus(at, 0.001),
      response === "APPROVED"
        ? "Cotización aprobada por el cliente."
        : "Cotización rechazada por el cliente.",
    );
  }

  private approvedTotal(): number {
    return (this.order.quote?.items ?? []).reduce(
      (total, item) =>
        total +
        (item.options.find((option) => option.isSelected)?.priceCents ?? 0),
      0,
    );
  }

  /**
   * "Trabajo terminado": registra lo ejecutado (por defecto, lo aprobado en la
   * cotización) y pasa a LISTO_PARA_ENTREGA.
   */
  finish(
    technicianKey: string,
    at: Date,
    executed?: {
      type: "SERVICE" | "PART";
      description: string;
      priceCents: number;
    }[],
  ) {
    const lines =
      executed ??
      (this.order.quote?.items ?? []).flatMap((item) => {
        const option = item.options.find((candidate) => candidate.isSelected);
        if (!option) return [];
        return [
          {
            type: item.type,
            description: option.description
              ? `${item.description} (${option.description})`
              : item.description,
            priceCents: option.priceCents,
          },
        ];
      });
    for (const line of lines) {
      this.order.settlementItems.push({
        ...line,
        createdByKey: technicianKey,
        createdAt: at,
      });
    }
    this.event({
      type: "SETTLEMENT_RECORDED",
      actorKey: technicianKey,
      detail: lines
        .map((line) => `${line.description}: ${formatPEN(line.priceCents)}`)
        .join("\n"),
      at,
    });
    return this.move(
      "LISTO_PARA_ENTREGA",
      technicianKey,
      plus(at, 0.001),
      "Trabajo terminado.",
    );
  }

  /** Trabajo de descarte (lo registra el administrador). */
  discard(adminKey: string, at: Date, description: string, priceCents: number) {
    this.order.settlementItems.push({
      type: "DISCARD",
      description,
      priceCents,
      createdByKey: adminKey,
      createdAt: at,
    });
    this.event({
      type: "SETTLEMENT_RECORDED",
      actorKey: adminKey,
      detail: `Trabajo de descarte: ${description} (${formatPEN(priceCents)}).`,
      at,
    });
    return this;
  }

  /** Ajuste de la tarifa de diagnóstico solo de esta orden (con motivo). */
  adjustDiagnosisFee(
    adminKey: string,
    at: Date,
    cents: number,
    reason: string,
  ) {
    this.order.diagnosisFeeOverrideCents = cents;
    this.event({
      type: "TARIFF_ADJUSTED",
      actorKey: adminKey,
      detail: `Diagnóstico de esta orden: de ${formatPEN(DEMO_TARIFFS.minDiagnosisFeeCents)} a ${formatPEN(cents)}. Motivo: ${reason}`,
      at,
    });
    return this;
  }

  /** Clasificación del técnico en EVALUACION_GARANTIA (HU-17). */
  classify(
    technicianKey: string,
    at: Date,
    cause: WarrantyCause,
    reason: string,
  ) {
    this.order.warrantyCause = cause;
    this.order.warrantyCauseReason = reason;
    const labels: Record<WarrantyCause, string> = {
      MISUSE: "Mal uso",
      SOFTWARE: "Problema de software/configuración",
      FACTORY_DEFECT: "Defecto de fábrica",
    };
    return this.move(
      cause === "FACTORY_DEFECT" ? "ENVIADO_A_STA" : "DERIVADO_A_SERVICIO",
      technicianKey,
      at,
      `${labels[cause]}: ${reason}`,
    );
  }

  /** Envío registrado a la marca (HU-18). */
  ship(adminKey: string, at: Date, staName: string) {
    this.order.staName = staName;
    this.order.staSentAt = dateOnly(at);
    this.event({
      type: "STA_SENT",
      actorKey: adminKey,
      detail: `Enviado a ${staName}, el ${plainDate(at)}.`,
      at,
    });
    return this;
  }

  /** Respuesta de la marca al volver el equipo (HU-19, HU-28, HU-29). */
  resolve(
    adminKey: string,
    at: Date,
    resolution: StaResolution,
    extra: { quoteCents?: number; creditProduct?: string } = {},
  ) {
    this.order.staResolution = resolution;
    this.order.staReturnedAt = dateOnly(at);
    const to: OrderStatus =
      resolution === "EXTERNAL_QUOTE"
        ? "ESPERANDO_APROB_STA"
        : resolution === "CREDIT_NOTE"
          ? "CERRADO_NOTA_CREDITO"
          : "LISTO_ENTREGA_GARANTIA";
    if (resolution === "EXTERNAL_QUOTE") {
      this.order.staQuoteCents = extra.quoteCents ?? null;
      this.order.staQuoteResponse = "PENDING";
    }
    if (resolution === "CREDIT_NOTE") {
      this.order.creditNoteType = "PRODUCT_EXCHANGE";
      this.order.creditNoteProduct = extra.creditProduct ?? null;
    }
    const details: Record<StaResolution, string> = {
      WARRANTY_APPROVED: "Garantía aprobada (reparado o cambiado).",
      USER_FAULT: `Falla de usuario. Gestión de garantía: ${formatPEN(DEMO_TARIFFS.managementFeeCents)}.`,
      EXTERNAL_QUOTE: `Cotización externa: reparación de la marca por ${formatPEN(extra.quoteCents ?? 0)}. Gestión de garantía: ${formatPEN(DEMO_TARIFFS.managementFeeCents)}.`,
      CREDIT_NOTE: `Nota de crédito: canje por ${extra.creditProduct ?? "un producto equivalente"}.`,
    };
    this.event({
      type: "STA_RESOLVED",
      actorKey: adminKey,
      fromStatus: this.order.status,
      toStatus: to,
      detail: details[resolution],
      at,
    });
    this.order.status = to;
    return this;
  }

  /** El cliente responde la cotización de la marca desde su consulta (HU-28). */
  respondBrand(response: "APPROVED" | "REJECTED", at: Date) {
    this.order.staQuoteResponse = response;
    this.order.staQuoteRespondedAt = at;
    this.event({
      type: response === "APPROVED" ? "QUOTE_APPROVED" : "QUOTE_REJECTED",
      actorKey: null,
      detail:
        response === "APPROVED"
          ? "El cliente aprobó la cotización de la marca."
          : "El cliente rechazó la cotización de la marca.",
      at,
    });
    return this.move(
      "LISTO_ENTREGA_GARANTIA",
      null,
      plus(at, 0.001),
      response === "APPROVED"
        ? "Cotización de la marca aprobada por el cliente."
        : "Cotización de la marca rechazada por el cliente.",
    );
  }

  /** Lo que se cobra al entregar, con el mismo cálculo que la aplicación. */
  chargesCents(): { totalCents: number; caseLabel: string } {
    const readyEvent = [...this.order.events]
      .reverse()
      .find(
        (event) =>
          event.type === "STATUS_CHANGED" &&
          event.toStatus === "LISTO_PARA_ENTREGA",
      );
    const settlementCase = settlementCaseFor({
      status: this.order.status,
      isReentry: this.order.originalOrderKey !== null,
      readyFrom: readyEvent?.fromStatus ?? null,
      staResolution: this.order.staResolution,
      staQuote:
        this.order.staQuoteCents !== null && this.order.staQuoteResponse
          ? {
              amountCents: this.order.staQuoteCents,
              response: this.order.staQuoteResponse,
            }
          : null,
      items: this.order.settlementItems.map((item) => ({
        type: item.type,
        description: item.description,
        amountCents: item.priceCents,
      })),
    });
    if (!settlementCase) {
      throw new Error(`${this.order.key}: no tiene liquidación para cobrar.`);
    }
    const tariffs = resolveOrderTariffs(DEMO_TARIFFS, {
      diagnosisFeeCents: this.order.diagnosisFeeOverrideCents,
      managementFeeCents: this.order.managementFeeOverrideCents,
    });
    return {
      totalCents: calculateSettlement(settlementCase, tariffs).totalCents,
      caseLabel: SETTLEMENT_CASE_LABELS[settlementCase.kind],
    };
  }

  /** Entrega con el cobro del total exacto de la liquidación (HU-33). */
  deliver(adminKey: string, at: Date, method: PaymentMethod) {
    const { totalCents, caseLabel } = this.chargesCents();
    const paidMethod = totalCents > 0 ? method : null;
    this.order.delivery = {
      deliveredAt: at,
      paidCents: totalCents,
      method: paidMethod,
      paidBranchKey: this.order.branchKey,
      takenByKey: adminKey,
    };
    if (paidMethod) {
      this.event({
        type: "PAYMENT_RECORDED",
        actorKey: adminKey,
        detail: `Cobro de ${formatPEN(totalCents)} en ${PAYMENT_METHOD_LABELS[paidMethod].toLowerCase()} (${caseLabel.toLowerCase()}).`,
        at,
      });
    }
    this.event({
      type: "DELIVERED",
      actorKey: adminKey,
      fromStatus: this.order.status,
      toStatus: "ENTREGADO",
      detail:
        totalCents > 0
          ? "Equipo entregado al cliente."
          : "Equipo entregado al cliente. Sin cobro (S/ 0.00).",
      at: plus(at, 0.001),
    });
    this.order.status = "ENTREGADO";
    this.order.isPriority = false;
    return this;
  }
}

/** `date` más `hours` horas (fracciones permitidas). */
function plus(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * MS_PER_HOUR);
}

/** Fecha (sin hora) en America/Lima, como la guarda una columna @db.Date. */
function dateOnly(date: Date): Date {
  const lima = new Date(date.getTime() - 5 * MS_PER_HOUR);
  return new Date(
    Date.UTC(lima.getUTCFullYear(), lima.getUTCMonth(), lima.getUTCDate()),
  );
}

function plainDate(date: Date): string {
  const day = dateOnly(date);
  const dd = String(day.getUTCDate()).padStart(2, "0");
  const mm = String(day.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${day.getUTCFullYear()}`;
}

/** Hace `months` meses (fecha de compra de una garantía). */
function monthsAgo(now: Date, months: number): Date {
  const day = dateOnly(now);
  return new Date(
    Date.UTC(
      day.getUTCFullYear(),
      day.getUTCMonth() - months,
      day.getUTCDate(),
    ),
  );
}

// ── El plan ────────────────────────────────────────────────────

/** Arma todos los datos ficticios con fechas relativas a `now`. */
export function buildDemoPlan(now: Date): DemoPlan {
  /** Hace `days` días y `hours` horas. */
  const ago: Clock = (days, hours = 0) =>
    new Date(now.getTime() - (days * 24 + hours) * MS_PER_HOUR);
  const drafts: OrderDraft[] = [];
  const add = (input: OrderInput) => {
    const draft = new OrderDraft(input);
    drafts.push(draft);
    return draft;
  };

  // ── Historial: reparaciones entregadas en las últimas 8 semanas ──
  // Alimenta los cobros de hoy, la semana y el mes, y el gráfico de tendencias.
  const routine: {
    branch: DemoBranchKey;
    customer: string;
    tech: string;
    admin: string;
    received: number;
    method: PaymentMethod;
    equipment: EquipmentTypeName;
    brand: string;
    model: string;
    fault: string;
    lines: {
      type: "SERVICE" | "PART";
      description: string;
      priceCents: number;
    }[];
  }[] = [
    {
      branch: "CEN",
      customer: "c2",
      tech: "techCEN1",
      admin: "adminCEN",
      received: 55,
      method: "CASH",
      equipment: "Laptop",
      brand: "Asus",
      model: "VivoBook 15",
      fault: "Pantalla con líneas",
      lines: [
        {
          type: "SERVICE",
          description: "Cambio de pantalla",
          priceCents: 6000,
        },
        { type: "PART", description: 'Pantalla 15.6"', priceCents: 28000 },
      ],
    },
    {
      branch: "NOR",
      customer: "c4",
      tech: "techNOR1",
      admin: "adminNOR",
      received: 50,
      method: "YAPE_PLIN",
      equipment: "Computadora de escritorio",
      brand: "Genérica",
      model: "Core i5",
      fault: "No da video",
      lines: [
        {
          type: "SERVICE",
          description: "Diagnóstico y reparación",
          priceCents: 8000,
        },
        { type: "PART", description: "Memoria RAM 8 GB", priceCents: 14000 },
      ],
    },
    {
      branch: "SUR",
      customer: "c6",
      tech: "techSUR1",
      admin: "adminSUR",
      received: 47,
      method: "CARD",
      equipment: "Impresora",
      brand: "Epson",
      model: "L4260",
      fault: "No jala papel",
      lines: [
        {
          type: "SERVICE",
          description: "Mantenimiento y cambio de rodillo",
          priceCents: 7000,
        },
      ],
    },
    {
      branch: "CEN",
      customer: "e1",
      tech: "techCEN2",
      admin: "adminCEN",
      received: 41,
      method: "TRANSFER",
      equipment: "Laptop",
      brand: "Dell",
      model: "Latitude 5420",
      fault: "Mantenimiento preventivo",
      lines: [
        {
          type: "SERVICE",
          description: "Mantenimiento preventivo",
          priceCents: 9000,
        },
      ],
    },
    {
      branch: "NOR",
      customer: "c9",
      tech: "techNOR2",
      admin: "adminNOR",
      received: 36,
      method: "CASH",
      equipment: "Monitor",
      brand: "Samsung",
      model: "S24",
      fault: "Parpadea",
      lines: [
        {
          type: "SERVICE",
          description: "Reparación de fuente",
          priceCents: 8500,
        },
      ],
    },
    {
      branch: "CEN",
      customer: "c10",
      tech: "techCEN1",
      admin: "adminCEN",
      received: 32,
      method: "YAPE_PLIN",
      equipment: "Laptop",
      brand: "Lenovo",
      model: "ThinkPad E14",
      fault: "Teclado no responde",
      lines: [
        { type: "SERVICE", description: "Cambio de teclado", priceCents: 5000 },
        {
          type: "PART",
          description: "Teclado ThinkPad E14",
          priceCents: 16000,
        },
      ],
    },
    {
      branch: "SUR",
      customer: "c12",
      tech: "techSUR1",
      admin: "adminSUR",
      received: 27,
      method: "CASH",
      equipment: "Computadora de escritorio",
      brand: "HP",
      model: "ProDesk 400",
      fault: "Muy lenta",
      lines: [
        {
          type: "SERVICE",
          description: "Formateo e instalación",
          priceCents: 6000,
        },
        { type: "PART", description: "Disco SSD 480 GB", priceCents: 17000 },
      ],
    },
    {
      branch: "NOR",
      customer: "e2",
      tech: "techNOR1",
      admin: "adminNOR",
      received: 22,
      method: "TRANSFER",
      equipment: "Impresora",
      brand: "Canon",
      model: "G3110",
      fault: "Error de cabezal",
      lines: [
        {
          type: "SERVICE",
          description: "Limpieza de cabezal",
          priceCents: 6500,
        },
      ],
    },
    {
      branch: "CEN",
      customer: "c5",
      tech: "techCEN2",
      admin: "adminCEN",
      received: 16,
      method: "CARD",
      equipment: "Laptop",
      brand: "Acer",
      model: "Aspire 5",
      fault: "Se apaga sola",
      lines: [
        {
          type: "SERVICE",
          description: "Limpieza y cambio de pasta térmica",
          priceCents: 7000,
        },
      ],
    },
    {
      branch: "SUR",
      customer: "c7",
      tech: "techSUR1",
      admin: "adminSUR",
      received: 11,
      method: "YAPE_PLIN",
      equipment: "Monitor",
      brand: "LG",
      model: "22MK400",
      fault: "No enciende",
      lines: [
        {
          type: "SERVICE",
          description: "Reparación de fuente",
          priceCents: 8000,
        },
        { type: "PART", description: "Condensadores", priceCents: 3000 },
      ],
    },
    {
      branch: "NOR",
      customer: "c11",
      tech: "techNOR2",
      admin: "adminNOR",
      received: 8,
      method: "CASH",
      equipment: "Laptop",
      brand: "HP",
      model: "240 G8",
      fault: "Bisagra rota",
      lines: [
        {
          type: "SERVICE",
          description: "Cambio de bisagras",
          priceCents: 6000,
        },
        { type: "PART", description: "Juego de bisagras", priceCents: 9000 },
      ],
    },
    {
      branch: "CEN",
      customer: "c9",
      tech: "techCEN1",
      admin: "adminCEN",
      received: 5,
      method: "YAPE_PLIN",
      equipment: "Impresora",
      brand: "Epson",
      model: "L3250",
      fault: "Imprime con rayas",
      lines: [
        {
          type: "SERVICE",
          description: "Limpieza de cabezal y alineación",
          priceCents: 6000,
        },
      ],
    },
    {
      branch: "SUR",
      customer: "c3",
      tech: "techSUR1",
      admin: "adminSUR",
      received: 3,
      method: "CARD",
      equipment: "Laptop",
      brand: "Lenovo",
      model: "IdeaPad 3",
      fault: "Puerto de carga flojo",
      lines: [
        {
          type: "SERVICE",
          description: "Cambio de puerto de carga",
          priceCents: 7000,
        },
        { type: "PART", description: "Puerto DC", priceCents: 2500 },
      ],
    },
  ];
  routine.forEach((spec, index) => {
    const received = ago(spec.received, 3);
    const draft = add({
      key: `hist${index + 1}`,
      branch: spec.branch,
      customer: spec.customer,
      createdBy: spec.admin,
      receivedAt: received,
      equipmentType: spec.equipment,
      brand: spec.brand,
      model: spec.model,
      fault: spec.fault,
    }).assign(spec.tech, spec.admin, plus(received, 1));
    // La mitad pasa por cotización; la otra mitad es servicio directo.
    if (index % 2 === 0) {
      draft
        .move(
          "ESPERANDO_APROBACION",
          spec.tech,
          plus(received, 20),
          "Requiere cotización.",
        )
        .quote(
          spec.admin,
          plus(received, 22),
          spec.lines.map((line): QuoteLineInput =>
            line.type === "SERVICE"
              ? {
                  type: "SERVICE",
                  description: line.description,
                  priceCents: line.priceCents,
                }
              : {
                  type: "PART",
                  description: line.description,
                  options: [{ description: null, priceCents: line.priceCents }],
                },
          ),
        )
        .respond("APPROVED", plus(received, 26))
        .finish(spec.tech, plus(received, 50));
    } else {
      draft
        .move(
          "EN_REPARACION",
          spec.tech,
          plus(received, 20),
          "Servicio directo.",
        )
        .finish(spec.tech, plus(received, 44), spec.lines);
    }
    draft.deliver(spec.admin, plus(received, 70), spec.method);
  });

  // Hoy: una entrega cobrada hoy (el panel muestra lo cobrado hoy).
  const today = add({
    key: "hoy",
    branch: "CEN",
    customer: "c8",
    createdBy: "adminCEN",
    receivedAt: ago(2, 4),
    equipmentType: "Laptop",
    brand: "HP",
    model: "Pavilion 14",
    fault: "Ventilador hace ruido",
  })
    .assign("techCEN2", "adminCEN", ago(2, 3))
    .move("EN_REPARACION", "techCEN2", ago(1, 20), "Servicio directo.")
    .finish("techCEN2", ago(1, 2), [
      {
        type: "SERVICE",
        description: "Cambio de ventilador",
        priceCents: 5000,
      },
      {
        type: "PART",
        description: "Ventilador HP Pavilion 14",
        priceCents: 9500,
      },
    ]);
  today.deliver("adminCEN", ago(0, 1), "YAPE_PLIN");

  // Cotización rechazada y entregada, con el diagnóstico exonerado por motivo.
  add({
    key: "exonerada",
    branch: "NOR",
    customer: "c10",
    createdBy: "adminNOR",
    receivedAt: ago(19, 2),
    equipmentType: "Computadora de escritorio",
    brand: "Lenovo",
    model: "ThinkCentre M70",
    fault: "No enciende",
  })
    .assign("techNOR1", "adminNOR", ago(19, 1))
    .move(
      "ESPERANDO_APROBACION",
      "techNOR1",
      ago(18, 4),
      "Requiere cotización.",
    )
    .quote("adminNOR", ago(18, 2), [
      {
        type: "SERVICE",
        description: "Cambio de fuente de poder",
        priceCents: 5000,
      },
      {
        type: "PART",
        description: "Fuente de poder 500 W",
        options: [
          { description: "Genérica", priceCents: 12000 },
          { description: "Certificada 80 Plus", priceCents: 21000 },
        ],
        recommended: 1,
      },
    ])
    .respond("REJECTED", ago(17, 6))
    .adjustDiagnosisFee(
      "adminNOR",
      ago(16, 3),
      0,
      "cliente frecuente de la sucursal.",
    )
    .deliver("adminNOR", ago(16, 2), "CASH");

  // Garantía de la marca: falla de usuario (se cobra la gestión) y entregada.
  add({
    key: "fallaUsuario",
    type: "WARRANTY",
    branch: "SUR",
    customer: "c4",
    createdBy: "adminSUR",
    receivedAt: ago(30, 2),
    equipmentType: "Impresora",
    brand: "Epson",
    model: "EcoTank L3210",
    serialNumber: "X5DEMO0001",
    fault: "No imprime en negro",
    accessories: ["CABLE"],
    warranty: {
      receipt: "B001-000101",
      purchaseDate: monthsAgo(now, 6),
      months: 12,
    },
  })
    .move("EVALUACION_GARANTIA", "adminSUR", ago(30, 1), "Garantía vigente.")
    .assign("techSUR1", "adminSUR", ago(30, 0))
    .classify(
      "techSUR1",
      ago(29, 3),
      "FACTORY_DEFECT",
      "Cabezal sin respuesta tras limpieza.",
    )
    .ship("adminSUR", ago(28, 4), "Servicio técnico autorizado Epson (ejemplo)")
    .resolve("adminSUR", ago(20, 3), "USER_FAULT")
    .deliver("adminSUR", ago(19, 4), "CASH");

  // Garantía de la marca: cotización externa aprobada y entregada.
  add({
    key: "cotizacionMarcaEntregada",
    type: "WARRANTY",
    branch: "CEN",
    customer: "c1",
    createdBy: "adminCEN",
    receivedAt: ago(40, 2),
    equipmentType: "Laptop",
    brand: "Lenovo",
    model: "IdeaPad Slim 3",
    serialNumber: "PF-DEMO-0002",
    fault: "Pantalla no enciende",
    warranty: {
      receipt: "F001-000202",
      purchaseDate: monthsAgo(now, 9),
      months: 12,
    },
  })
    .move("EVALUACION_GARANTIA", "adminCEN", ago(40, 1), "Garantía vigente.")
    .assign("techCEN1", "adminCEN", ago(40, 0))
    .classify(
      "techCEN1",
      ago(39, 3),
      "FACTORY_DEFECT",
      "Falla del panel sin golpes visibles.",
    )
    .ship(
      "adminCEN",
      ago(38, 4),
      "Servicio técnico autorizado Lenovo (ejemplo)",
    )
    .resolve("adminCEN", ago(30, 3), "EXTERNAL_QUOTE", { quoteCents: 32000 })
    .respondBrand("APPROVED", ago(29, 5))
    .deliver("adminCEN", ago(24, 3), "CARD");

  // Orden original del reingreso: reparada en tienda y entregada hace 20 días.
  const original = add({
    key: "original",
    branch: "CEN",
    customer: "c3",
    createdBy: "adminCEN",
    receivedAt: ago(25, 2),
    equipmentType: "Laptop",
    brand: "Asus",
    model: "TUF Gaming F15",
    serialNumber: "ASUS-DEMO-0003",
    fault: "Se calienta y se apaga jugando",
  })
    .assign("techCEN1", "adminCEN", ago(25, 1))
    .move("EN_REPARACION", "techCEN1", ago(24, 5), "Servicio directo.")
    .finish("techCEN1", ago(22, 4), [
      {
        type: "SERVICE",
        description: "Limpieza interna y pasta térmica",
        priceCents: 9000,
      },
      { type: "PART", description: "Ventilador de CPU", priceCents: 11000 },
    ])
    .deliver("adminCEN", ago(20, 3), "CARD");

  // ── Órdenes activas: una o más por cada estado del cuadro ──

  add({
    key: "ingresado",
    branch: "CEN",
    customer: "c1",
    createdBy: "adminCEN",
    receivedAt: ago(0, 2),
    equipmentType: "Laptop",
    brand: "Lenovo",
    model: "IdeaPad 3",
    fault: "No enciende, no muestra luces.",
    accessories: ["CHARGER", "CASE"],
    conditions: ["SCRATCHES"],
    physicalNotes: "Rayaduras leves en la tapa.",
  });

  add({
    key: "diagnostico",
    branch: "CEN",
    customer: "c5",
    createdBy: "adminCEN",
    receivedAt: ago(1, 5),
    equipmentType: "Impresora",
    brand: "Epson",
    model: "L3250",
    fault: "Mancha las hojas al imprimir.",
    accessories: ["CABLE"],
  }).assign("techCEN2", "adminCEN", ago(1, 4));

  // Estancada: más de 3 días sin cambiar de estado.
  add({
    key: "estancada",
    branch: "NOR",
    customer: "c6",
    createdBy: "adminNOR",
    receivedAt: ago(7, 3),
    equipmentType: "Computadora de escritorio",
    brand: "Genérica",
    model: "Ryzen 5",
    fault: "Se reinicia sola cada cierto tiempo.",
    accessories: ["CABLE"],
  })
    .assign("techNOR2", "adminNOR", ago(6, 6))
    .note(
      "techNOR2",
      ago(4, 2),
      "Se reprodujo la falla; se prueba con otra fuente.",
    );

  add({
    key: "cotizacionPendiente",
    branch: "CEN",
    customer: "c8",
    createdBy: "adminCEN",
    receivedAt: ago(4, 4),
    equipmentType: "Laptop",
    brand: "HP",
    model: "Pavilion 15",
    serialNumber: "5CD-DEMO-0004",
    fault: "La batería no carga.",
  })
    .assign("techCEN1", "adminCEN", ago(4, 3))
    .move("ESPERANDO_APROBACION", "techCEN1", ago(3, 2), "Requiere cotización.")
    .quote("adminCEN", ago(2, 5), [
      {
        type: "SERVICE",
        description: "Diagnóstico y mano de obra",
        priceCents: 8000,
      },
      {
        type: "PART",
        description: "Batería",
        options: [
          { description: "Genérica", priceCents: 12000 },
          { description: "Original HP", priceCents: 25000 },
        ],
        recommended: 1,
      },
    ]);

  // Cotización por registrar (el técnico la pidió; el administrador aún no).
  add({
    key: "cotizacionPorRegistrar",
    branch: "NOR",
    customer: "e2",
    createdBy: "adminNOR",
    receivedAt: ago(2, 6),
    equipmentType: "Computadora de escritorio",
    brand: "HP",
    model: "EliteDesk 800",
    fault: "No reconoce el disco duro.",
    accessories: ["CABLE"],
  })
    .assign("techNOR1", "adminNOR", ago(2, 5))
    .move(
      "ESPERANDO_APROBACION",
      "techNOR1",
      ago(1, 3),
      "Requiere cotización.",
    );

  add({
    key: "reparacionAprobada",
    branch: "SUR",
    customer: "c7",
    createdBy: "adminSUR",
    receivedAt: ago(6, 2),
    equipmentType: "Monitor",
    brand: "LG",
    model: "24MP400",
    fault: "Sin imagen, la luz enciende.",
    accessories: ["CABLE"],
  })
    .assign("techSUR1", "adminSUR", ago(6, 1))
    .move("ESPERANDO_APROBACION", "techSUR1", ago(5, 4), "Requiere cotización.")
    .quote("adminSUR", ago(5, 2), [
      {
        type: "SERVICE",
        description: "Reparación de placa de video",
        priceCents: 9000,
      },
      {
        type: "PART",
        description: "Inverter",
        options: [
          { description: "Compatible", priceCents: 4500 },
          { description: "Original LG", priceCents: 8000 },
        ],
        recommended: 1,
      },
    ])
    .respond("APPROVED", ago(4, 6), [0]);

  add({
    key: "servicioDirecto",
    branch: "NOR",
    customer: "c11",
    createdBy: "adminNOR",
    receivedAt: ago(2, 3),
    equipmentType: "Computadora de escritorio",
    brand: "Dell",
    model: "OptiPlex 3080",
    fault: "Muy lenta, mantenimiento general.",
  })
    .assign("techNOR2", "adminNOR", ago(2, 2))
    .move("EN_REPARACION", "techNOR2", ago(1, 5), "Servicio directo.");

  add({
    key: "listoReparado",
    branch: "CEN",
    customer: "e1",
    createdBy: "adminCEN",
    receivedAt: ago(5, 3),
    equipmentType: "Laptop",
    brand: "Dell",
    model: "Inspiron 15",
    serialNumber: "DL-DEMO-0005",
    fault: "Pantalla rota.",
    conditions: ["CRACKS"],
    physicalNotes: "Pantalla con fisura en la esquina inferior.",
  })
    .assign("techCEN2", "adminCEN", ago(5, 2))
    .move("ESPERANDO_APROBACION", "techCEN2", ago(4, 6), "Requiere cotización.")
    .quote("adminCEN", ago(4, 4), [
      { type: "SERVICE", description: "Cambio de pantalla", priceCents: 6000 },
      {
        type: "PART",
        description: 'Pantalla 15.6" FHD',
        options: [
          { description: "Compatible", priceCents: 26000 },
          { description: "Original Dell", priceCents: 39000 },
        ],
        recommended: 1,
      },
    ])
    .respond("APPROVED", ago(4, 1), [1])
    .finish("techCEN2", ago(1, 3));

  add({
    key: "listoRechazada",
    branch: "NOR",
    customer: "c12",
    createdBy: "adminNOR",
    receivedAt: ago(6, 4),
    equipmentType: "Laptop",
    brand: "Toshiba",
    model: "Satellite C55",
    fault: "No enciende después de un apagón.",
  })
    .assign("techNOR1", "adminNOR", ago(6, 3))
    .move("ESPERANDO_APROBACION", "techNOR1", ago(5, 2), "Requiere cotización.")
    .quote("adminNOR", ago(5, 1), [
      {
        type: "SERVICE",
        description: "Reparación de placa madre",
        priceCents: 18000,
      },
    ])
    .respond("REJECTED", ago(3, 4));

  add({
    key: "sinSolucion",
    branch: "SUR",
    customer: "c2",
    createdBy: "adminSUR",
    receivedAt: ago(5, 5),
    equipmentType: "Laptop",
    brand: "Samsung",
    model: "Book NP550",
    fault: "Se mojó con café.",
    conditions: ["DENTS"],
  })
    .assign("techSUR1", "adminSUR", ago(5, 4))
    .move(
      "LISTO_PARA_ENTREGA",
      "techSUR1",
      ago(2, 6),
      "Sin solución: placa madre con corrosión por líquido, sin repuesto disponible.",
    )
    .discard("adminSUR", ago(2, 3), "Respaldo de información del disco", 4000);

  add({
    key: "reingreso",
    branch: "CEN",
    customer: "c3",
    createdBy: "adminCEN",
    receivedAt: ago(0, 5),
    equipmentType: "Laptop",
    brand: "Asus",
    model: "TUF Gaming F15",
    serialNumber: "ASUS-DEMO-0003",
    fault: "Vuelve a calentarse y apagarse jugando.",
    reentryOf: original.order,
  }).assign("techCEN1", "adminCEN", ago(0, 4));

  // ── Camino de garantía ──

  add({
    key: "garantiaIngresada",
    type: "WARRANTY",
    branch: "CEN",
    customer: "c11",
    createdBy: "adminCEN",
    receivedAt: ago(0, 3),
    equipmentType: "Laptop",
    brand: "HP",
    model: "Victus 15",
    serialNumber: "5CG-DEMO-0006",
    fault: "Algunas teclas no funcionan.",
    warranty: {
      receipt: "B002-000303",
      purchaseDate: monthsAgo(now, 5),
      months: 12,
    },
  });

  add({
    key: "evaluacion",
    type: "WARRANTY",
    branch: "NOR",
    customer: "c9",
    createdBy: "adminNOR",
    receivedAt: ago(2, 2),
    equipmentType: "Monitor",
    brand: "Samsung",
    model: "Odyssey G3",
    fault: "Píxeles muertos en el centro.",
    accessories: ["CABLE"],
    warranty: {
      receipt: "F002-000404",
      purchaseDate: monthsAgo(now, 3),
      months: 12,
    },
  })
    .move("EVALUACION_GARANTIA", "adminNOR", ago(2, 1), "Garantía vigente.")
    .assign("techNOR1", "adminNOR", ago(1, 6));

  add({
    key: "derivado",
    type: "WARRANTY",
    branch: "SUR",
    customer: "c12",
    createdBy: "adminSUR",
    receivedAt: ago(3, 3),
    equipmentType: "Laptop",
    brand: "Lenovo",
    model: "V15 G2",
    fault: "La tapa no cierra bien.",
    conditions: ["DENTS"],
    physicalNotes: "Golpe en la esquina de la bisagra derecha.",
    warranty: {
      receipt: "B003-000505",
      purchaseDate: monthsAgo(now, 8),
      months: 12,
    },
  })
    .move("EVALUACION_GARANTIA", "adminSUR", ago(3, 2), "Garantía vigente.")
    .assign("techSUR1", "adminSUR", ago(3, 1))
    .classify(
      "techSUR1",
      ago(2, 4),
      "MISUSE",
      "Golpe en la bisagra; no lo cubre la garantía.",
    );

  add({
    key: "porEnviar",
    type: "WARRANTY",
    branch: "CEN",
    customer: "c2",
    createdBy: "adminCEN",
    receivedAt: ago(3, 1),
    equipmentType: "Impresora",
    brand: "HP",
    model: "Smart Tank 515",
    serialNumber: "CN-DEMO-0007",
    fault: "Error de cartucho al encender.",
    accessories: ["CABLE"],
    warranty: {
      receipt: "F003-000606",
      purchaseDate: monthsAgo(now, 4),
      months: 12,
    },
  })
    .move("EVALUACION_GARANTIA", "adminCEN", ago(3, 0), "Garantía vigente.")
    .assign("techCEN2", "adminCEN", ago(2, 22))
    .classify(
      "techCEN2",
      ago(2, 3),
      "FACTORY_DEFECT",
      "Sensor de cartucho defectuoso.",
    );

  add({
    key: "enviado",
    type: "WARRANTY",
    branch: "NOR",
    customer: "c5",
    createdBy: "adminNOR",
    receivedAt: ago(12, 2),
    equipmentType: "Laptop",
    brand: "Lenovo",
    model: "IdeaPad Gaming 3",
    serialNumber: "PF-DEMO-0008",
    fault: "No carga la batería.",
    warranty: {
      receipt: "B004-000707",
      purchaseDate: monthsAgo(now, 10),
      months: 12,
    },
  })
    .move("EVALUACION_GARANTIA", "adminNOR", ago(12, 1), "Garantía vigente.")
    .assign("techNOR2", "adminNOR", ago(12, 0))
    .classify(
      "techNOR2",
      ago(11, 4),
      "FACTORY_DEFECT",
      "Circuito de carga sin respuesta.",
    )
    .ship(
      "adminNOR",
      ago(10, 3),
      "Servicio técnico autorizado Lenovo (ejemplo)",
    );

  add({
    key: "esperandoMarca",
    type: "WARRANTY",
    branch: "CEN",
    customer: "c10",
    createdBy: "adminCEN",
    receivedAt: ago(20, 3),
    equipmentType: "Laptop",
    brand: "HP",
    model: "ProBook 440",
    serialNumber: "5CD-DEMO-0009",
    fault: "Se apaga al moverla.",
    warranty: {
      receipt: "F004-000808",
      purchaseDate: monthsAgo(now, 11),
      months: 12,
    },
  })
    .move("EVALUACION_GARANTIA", "adminCEN", ago(20, 2), "Garantía vigente.")
    .assign("techCEN1", "adminCEN", ago(20, 1))
    .classify(
      "techCEN1",
      ago(19, 5),
      "FACTORY_DEFECT",
      "Falso contacto en la placa.",
    )
    .ship("adminCEN", ago(18, 4), "Servicio técnico autorizado HP (ejemplo)")
    .resolve("adminCEN", ago(1, 5), "EXTERNAL_QUOTE", { quoteCents: 28000 });

  add({
    key: "garantiaLista",
    type: "WARRANTY",
    branch: "SUR",
    customer: "c8",
    createdBy: "adminSUR",
    receivedAt: ago(15, 4),
    equipmentType: "Monitor",
    brand: "AOC",
    model: "24B2XH",
    serialNumber: "AOC-DEMO-0010",
    fault: "No enciende.",
    accessories: ["CABLE"],
    warranty: {
      receipt: "B005-000909",
      purchaseDate: monthsAgo(now, 7),
      months: 12,
    },
  })
    .move("EVALUACION_GARANTIA", "adminSUR", ago(15, 3), "Garantía vigente.")
    .assign("techSUR1", "adminSUR", ago(15, 2))
    .classify(
      "techSUR1",
      ago(14, 6),
      "FACTORY_DEFECT",
      "Fuente interna dañada.",
    )
    .ship("adminSUR", ago(13, 3), "Servicio técnico autorizado AOC (ejemplo)")
    .resolve("adminSUR", ago(1, 4), "WARRANTY_APPROVED");

  add({
    key: "notaCredito",
    type: "WARRANTY",
    branch: "NOR",
    customer: "e1",
    createdBy: "adminNOR",
    receivedAt: ago(25, 2),
    equipmentType: "Impresora",
    brand: "Epson",
    model: "L3250",
    serialNumber: "X8DEMO0011",
    fault: "No prende después de la primera semana.",
    accessories: ["CABLE"],
    warranty: {
      receipt: "F005-001010",
      purchaseDate: monthsAgo(now, 2),
      months: 12,
    },
  })
    .move("EVALUACION_GARANTIA", "adminNOR", ago(25, 1), "Garantía vigente.")
    .assign("techNOR1", "adminNOR", ago(25, 0))
    .classify(
      "techNOR1",
      ago(24, 4),
      "FACTORY_DEFECT",
      "Placa lógica sin energía.",
    )
    .ship("adminNOR", ago(23, 3), "Servicio técnico autorizado Epson (ejemplo)")
    .resolve("adminNOR", ago(6, 2), "CREDIT_NOTE", {
      creditProduct: "Impresora Epson L3250 nueva",
    });

  // Garantía vencida: pasa a diagnóstico como servicio técnico.
  add({
    key: "garantiaVencida",
    type: "WARRANTY",
    branch: "SUR",
    customer: "c9",
    createdBy: "adminSUR",
    receivedAt: ago(1, 6),
    equipmentType: "Laptop",
    brand: "Acer",
    model: "Nitro 5",
    serialNumber: "NH-DEMO-0012",
    fault: "El touchpad no responde.",
    warranty: {
      receipt: "B006-001111",
      purchaseDate: monthsAgo(now, 20),
      months: 12,
    },
  })
    .move("EN_DIAGNOSTICO", "adminSUR", ago(1, 5), "Garantía vencida.")
    .assign("techSUR1", "adminSUR", ago(1, 4));

  // Transferida: la recibió Norte y la atiende Centro (conserva su número).
  add({
    key: "transferida",
    branch: "NOR",
    customer: "c4",
    createdBy: "adminNOR",
    receivedAt: ago(3, 5),
    equipmentType: "Laptop",
    brand: "Apple",
    model: "MacBook Air 2017",
    fault: "No reconoce el cargador.",
  })
    .assign("techNOR1", "adminNOR", ago(3, 4))
    .transfer(
      "CEN",
      "adminNOR",
      ago(2, 2),
      "el repuesto está en stock en la Sucursal Centro.",
    )
    .assign("techCEN1", "adminCEN", ago(1, 7));

  return finalizePlan(drafts, ago);
}

/** Numera las órdenes por sucursal en orden de ingreso y completa los textos. */
function finalizePlan(drafts: OrderDraft[], ago: Clock): DemoPlan {
  const orders = drafts
    .map((draft) => draft.order)
    .sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime());
  const counters: Record<DemoBranchKey, number> = { CEN: 0, NOR: 0, SUR: 0 };
  for (const order of orders) {
    counters[order.originBranchKey] += 1;
    order.number = formatOrderNumber(
      order.originBranchKey,
      counters[order.originBranchKey],
    );
  }
  const numbers = new Map(orders.map((order) => [order.key, order.number]));
  for (const order of orders) {
    const original = order.originalOrderKey
      ? numbers.get(order.originalOrderKey)
      : undefined;
    for (const event of order.events) {
      event.detail = event.detail
        .replace("{number}", order.number)
        .replace("{original}", original ?? "");
    }
  }

  return {
    tariffs: { ...DEMO_TARIFFS },
    branches: BRANCHES.map((branch) => ({
      ...branch,
      orderCounter: counters[branch.key],
    })),
    staff: STAFF,
    customers: CUSTOMERS,
    orders,
    tariffsChange: {
      actorKey: "gerencia",
      detail: `Tarifa mínima de diagnóstico: de S/ 0.00 a ${formatPEN(DEMO_TARIFFS.minDiagnosisFeeCents)}. / Monto de gestión: de S/ 0.00 a ${formatPEN(DEMO_TARIFFS.managementFeeCents)}.`,
      createdAt: ago(60),
    },
    // Recientes, para que sigan vigentes (vencen a los 7 días sin cambios).
    formDrafts: [
      {
        key: "borrador1",
        branchKey: "CEN",
        createdByKey: "adminCEN",
        equipmentType: "Laptop",
        values: {
          type: "SERVICE",
          documentType: "DNI",
          documentNumber: "10000010",
          name: "Daniel Navarro Pinto",
          whatsapp: "900100010",
          brand: "Lenovo",
          model: "IdeaPad 5",
          reportedFault: "La pantalla parpadea al mover la tapa.",
          accessories: ["CHARGER"],
        },
        customerName: "Daniel Navarro Pinto",
        documentNumber: "10000010",
        equipment: "Laptop · Lenovo · IdeaPad 5",
        updatedAt: ago(0, 3),
      },
      {
        key: "borrador2",
        branchKey: "NOR",
        createdByKey: "adminNOR",
        equipmentType: "Impresora",
        values: {
          type: "WARRANTY",
          documentType: "RUC",
          documentNumber: rucWithCheckDigit("2060000002"),
          brand: "Epson",
          reportedFault: "Mancha las hojas. El cliente traerá la boleta.",
        },
        customerName: null,
        documentNumber: rucWithCheckDigit("2060000002"),
        equipment: "Impresora · Epson",
        updatedAt: ago(1, 5),
      },
    ],
  };
}

/** Monto en céntimos como texto de Decimal(10, 2) para Prisma. */
export function decimal(cents: number): string {
  return centsToDecimalString(cents);
}
