import { describe, expect, it, vi } from "vitest";

import { fieldErrorsFromZod } from "@/lib/validation";

import {
  orderCreateSchema,
  orderCreateWithBranchSchema,
  orderFiltersSchema,
  ACCESSORIES_NOT_CHECKED,
  orderDeliverySchema,
  orderEditSchema,
  orderNoteSchema,
  orderStatusChangeSchema,
  CREDIT_NOTE_AMOUNT_NOT_POSITIVE,
  CREDIT_NOTE_AMOUNT_REQUIRED,
  CREDIT_NOTE_PRODUCT_REQUIRED,
  CREDIT_NOTE_TYPE_REQUIRED,
  STA_MANAGEMENT_REQUIRED,
  STA_QUOTE_NOT_POSITIVE,
  STA_QUOTE_REQUIRED,
  orderReentrySchema,
  orderReentryWithBranchSchema,
  REENTRY_SEARCH_INVALID,
  reentrySearchSchema,
  staCreditNoteSchema,
  staExternalQuoteSchema,
  staReturnSchema,
  staUserFaultSchema,
  staShipmentSchema,
  warrantyPurchaseSchema,
} from "./order";

const valid = {
  type: "SERVICE",
  documentType: "DNI",
  documentNumber: "12345678",
  name: "  Rosa Quispe  ",
  whatsapp: "+51 987 654 321",
  email: "",
  equipmentTypeId: "laptop",
  brand: "",
  model: " ThinkPad ",
  serialNumber: "",
  reportedFault: "No enciende",
  accessories: [],
  accessoriesOther: "",
  physicalConditions: [],
  physicalNotes: "",
  purchaseReceipt: "",
  purchaseDate: "",
  warrantyMonths: "",
  warrantyException: false,
};

function errorsOf(input: unknown) {
  const result = orderCreateSchema.safeParse(input);
  return result.success ? {} : fieldErrorsFromZod(result.error);
}

describe("orderCreateSchema", () => {
  it("normaliza los datos y deja vacíos como null (HU-06, criterio 2)", () => {
    const parsed = orderCreateSchema.parse(valid);
    expect(parsed).toMatchObject({
      name: "Rosa Quispe",
      whatsapp: "987654321",
      email: null,
      brand: null,
      model: "ThinkPad",
      serialNumber: null,
      accessoriesOther: null,
      physicalNotes: null,
    });
  });

  it("obliga a elegir el tipo de atención (HU-04, criterio 3)", () => {
    expect(errorsOf({ ...valid, type: undefined }).type).toBe(
      "Elige el tipo de atención.",
    );
    expect(errorsOf({ ...valid, type: "OTRO" }).type).toBe(
      "Elige el tipo de atención.",
    );
  });

  it("nombre, DNI y WhatsApp son obligatorios (HU-05, criterio 2)", () => {
    const errors = errorsOf({
      ...valid,
      name: " ",
      documentNumber: "",
      whatsapp: "",
    });
    expect(errors.name).toBe("Ingresa el nombre del cliente.");
    expect(errors.documentNumber).toBe("Ingresa el DNI.");
    expect(errors.whatsapp).toBeDefined();
  });

  it("el DNI debe tener 8 dígitos (HU-05, criterio 4)", () => {
    for (const documentNumber of ["1234567", "123456789", "1234567a"]) {
      expect(errorsOf({ ...valid, documentNumber }).documentNumber).toBe(
        "El DNI debe tener 8 dígitos.",
      );
    }
  });

  it("con RUC pide 11 dígitos válidos y la razón social", () => {
    const ruc = { ...valid, documentType: "RUC" };
    expect(errorsOf({ ...ruc, documentNumber: "" }).documentNumber).toBe(
      "Ingresa el RUC.",
    );
    expect(
      errorsOf({ ...ruc, documentNumber: "12345678" }).documentNumber,
    ).toBe("El RUC debe tener 11 dígitos.");
    expect(
      errorsOf({ ...ruc, documentNumber: "20601030014" }).documentNumber,
    ).toBe("El RUC no es válido.");
    expect(
      errorsOf({ ...ruc, documentNumber: "20601030013", name: "" }).name,
    ).toBe("Ingresa la razón social.");
    expect(
      orderCreateSchema.parse({
        ...ruc,
        documentNumber: "20601030013",
        name: "REXTIE S.A.C.",
      }),
    ).toMatchObject({
      documentType: "RUC",
      documentNumber: "20601030013",
      name: "REXTIE S.A.C.",
    });
  });

  it("muestra el error del documento aunque falten otros campos", () => {
    const errors = errorsOf({
      ...valid,
      documentNumber: "123",
      reportedFault: "",
      accessories: ["TECLADO"],
    });
    expect(errors.documentNumber).toBe("El DNI debe tener 8 dígitos.");
    expect(errors.reportedFault).toBeDefined();
  });

  it("rechaza un tipo de documento que no es DNI ni RUC", () => {
    expect(errorsOf({ ...valid, documentType: "CE" }).documentType).toBe(
      "Elige DNI o RUC.",
    );
  });

  it("el correo es opcional, pero si se escribe debe ser válido (HU-05, criterio 3)", () => {
    expect(errorsOf({ ...valid, email: "rosa@" }).email).toBe(
      "Ingresa un correo válido.",
    );
    expect(
      orderCreateSchema.parse({ ...valid, email: " Rosa@Mail.com " }).email,
    ).toBe("rosa@mail.com");
  });

  it("el tipo de equipo y la falla son obligatorios (HU-06, criterios 1 y 3)", () => {
    const errors = errorsOf({
      ...valid,
      equipmentTypeId: "",
      reportedFault: "",
    });
    expect(errors.equipmentTypeId).toBe("Elige el tipo de equipo.");
    expect(errors.reportedFault).toBe("Describe la falla reportada.");
  });

  it("ordena y quita repetidos en accesorios y estado físico (HU-07)", () => {
    const parsed = orderCreateSchema.parse({
      ...valid,
      accessories: ["MOUSE", "CHARGER", "MOUSE"],
      physicalConditions: ["DENTS", "SCRATCHES"],
    });
    expect(parsed.accessories).toEqual(["CHARGER", "MOUSE"]);
    expect(parsed.physicalConditions).toEqual(["SCRATCHES", "DENTS"]);
  });

  it("rechaza accesorios que no son de la lista", () => {
    expect(errorsOf({ ...valid, accessories: ["TECLADO"] }).accessories).toBe(
      "Revisa los accesorios.",
    );
  });

  it('"Otros" exige el detalle, y el detalle solo se guarda con la casilla', () => {
    expect(
      errorsOf({ ...valid, accessories: ["OTHER"] }).accessoriesOther,
    ).toBe("Indica qué otros accesorios deja.");
    expect(
      orderCreateSchema.parse({
        ...valid,
        accessories: ["OTHER"],
        accessoriesOther: "Funda",
      }).accessoriesOther,
    ).toBe("Funda");
    expect(
      orderCreateSchema.parse({ ...valid, accessoriesOther: "Funda" })
        .accessoriesOther,
    ).toBeNull();
  });

  it("la variante del administrador general exige la sucursal", () => {
    const result = orderCreateWithBranchSchema.safeParse(valid);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrorsFromZod(result.error).branchId).toBe(
        "Elige la sucursal.",
      );
    }
    expect(
      orderCreateWithBranchSchema.safeParse({ ...valid, branchId: "b1" })
        .success,
    ).toBe(true);
  });
});

describe("orderFiltersSchema (HU-08)", () => {
  it("ignora valores inválidos en la URL", () => {
    expect(
      orderFiltersSchema.parse({
        query: "  ",
        status: "INVENTADO",
        type: "SERVICE",
        branchId: "",
      }),
    ).toEqual({
      query: undefined,
      status: undefined,
      type: "SERVICE",
      branchId: undefined,
    });
  });
});

describe("orderNoteSchema (HU-13, criterio 2)", () => {
  it("no acepta notas vacías ni solo con espacios", () => {
    for (const note of ["", "   ", "\n"]) {
      const result = orderNoteSchema.safeParse({ note });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          "Escribe la nota del trabajo.",
        );
      }
    }
  });

  it("quita los espacios sobrantes y limita el largo", () => {
    expect(orderNoteSchema.parse({ note: "  Listo  " })).toEqual({
      note: "Listo",
    });
    expect(orderNoteSchema.safeParse({ note: "x".repeat(2001) }).success).toBe(
      false,
    );
  });
});

describe("orderStatusChangeSchema (HU-14)", () => {
  const base = { action: "NO_SOLUTION", expectedStatus: "EN_DIAGNOSTICO" };

  it("exige el texto cuando la acción lo pide", () => {
    const schema = orderStatusChangeSchema("Escribe el diagnóstico.");
    const result = schema.safeParse({ ...base, detail: "   " });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Escribe el diagnóstico.");
    expect(schema.parse({ ...base, detail: " Placa dañada " }).detail).toBe(
      "Placa dañada",
    );
  });

  it("sin texto obligatorio, el vacío se guarda como null", () => {
    const parsed = orderStatusChangeSchema(null).parse({
      ...base,
      action: "DIRECT_SERVICE",
      detail: "",
    });
    expect(parsed.detail).toBeNull();
  });

  it("rechaza un estado esperado que no existe y una acción vacía", () => {
    const schema = orderStatusChangeSchema(null);
    expect(
      schema.safeParse({ ...base, expectedStatus: "BORRADO", detail: "" })
        .success,
    ).toBe(false);
    expect(schema.safeParse({ ...base, action: "", detail: "" }).success).toBe(
      false,
    );
  });

  it("limita el texto a 2000 caracteres", () => {
    const result = orderStatusChangeSchema("Escribe el diagnóstico.").safeParse(
      { ...base, detail: "x".repeat(2001) },
    );
    expect(result.success).toBe(false);
  });
});

describe("orderDeliverySchema (HU-15)", () => {
  it("exige verificar los accesorios con el cliente (criterio 3)", () => {
    const result = orderDeliverySchema.safeParse({
      expectedStatus: "LISTO_PARA_ENTREGA",
      accessoriesChecked: false,
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(ACCESSORIES_NOT_CHECKED);
    expect(
      orderDeliverySchema.safeParse({
        expectedStatus: "LISTO_PARA_ENTREGA",
        accessoriesChecked: true,
        expectedTotalCents: "33000",
        paymentMethod: "CASH",
      }).success,
    ).toBe(true);
  });

  it("lleva el total que vio y el método de pago; sin método queda null (HU-33)", () => {
    expect(
      orderDeliverySchema.parse({
        expectedStatus: "LISTO_PARA_ENTREGA",
        accessoriesChecked: true,
        expectedTotalCents: "0",
        paymentMethod: "",
      }),
    ).toEqual({
      expectedStatus: "LISTO_PARA_ENTREGA",
      accessoriesChecked: true,
      expectedTotalCents: 0,
      paymentMethod: null,
    });
    for (const change of [
      { paymentMethod: "CHEQUE" },
      { expectedTotalCents: "-1" },
      { expectedTotalCents: "12.5" },
    ]) {
      expect(
        orderDeliverySchema.safeParse({
          expectedStatus: "LISTO_PARA_ENTREGA",
          accessoriesChecked: true,
          expectedTotalCents: "100",
          paymentMethod: "CASH",
          ...change,
        }).success,
      ).toBe(false);
    }
  });
});

describe("orderEditSchema (corrección de datos)", () => {
  const base = {
    equipmentTypeId: "laptop",
    brand: " HP ",
    model: "",
    serialNumber: "",
    reportedFault: "Se reinicia sola.",
    reason: "Error al registrar la marca.",
  };

  it("limpia los textos y guarda los opcionales vacíos como null", () => {
    expect(orderEditSchema.parse(base)).toEqual({
      ...base,
      brand: "HP",
      model: null,
      serialNumber: null,
    });
  });

  it("exige el motivo y la falla reportada", () => {
    const result = orderEditSchema.safeParse({
      ...base,
      reason: "  ",
      reportedFault: "",
    });
    expect(result.success).toBe(false);
    const messages = result.error?.issues.map((issue) => issue.message);
    expect(messages).toContain("Escribe el motivo de la corrección.");
    expect(messages).toContain("Describe la falla reportada.");
  });
});

describe("datos de compra de la garantía (HU-16, criterio 1)", () => {
  const purchase = {
    purchaseReceipt: " B001-123 ",
    purchaseDate: "2026-01-10",
    warrantyMonths: "12",
    warrantyException: false,
  };

  it("convierte el plazo a número y limpia el comprobante", () => {
    expect(warrantyPurchaseSchema.parse(purchase)).toEqual({
      ...purchase,
      purchaseReceipt: "B001-123",
      warrantyMonths: 12,
    });
  });

  it("rechaza fecha inválida o futura y plazos fuera de 1 a 120 meses", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T15:00:00Z"));
    try {
      for (const [field, value] of [
        ["purchaseDate", "2026-02-30"],
        ["purchaseDate", "2026-12-03"],
        ["warrantyMonths", "0"],
        ["warrantyMonths", "121"],
        ["warrantyMonths", "1.5"],
        ["purchaseReceipt", "  "],
      ] as const) {
        const result = warrantyPurchaseSchema.safeParse({
          ...purchase,
          [field]: value,
        });
        expect(result.success, `${field}=${value}`).toBe(false);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("en garantía los datos de compra son obligatorios; en servicio no", () => {
    const base = {
      ...valid,
      purchaseReceipt: "",
      purchaseDate: "",
      warrantyMonths: "",
      warrantyException: false,
    };
    const service = orderCreateSchema.parse({ ...base, type: "SERVICE" });
    expect(service.warranty).toBeNull();

    const result = orderCreateSchema.safeParse({ ...base, type: "WARRANTY" });
    expect(result.success).toBe(false);
    const fields = Object.keys(fieldErrorsFromZod(result.error!));
    expect(fields).toEqual(
      expect.arrayContaining([
        "purchaseReceipt",
        "purchaseDate",
        "warrantyMonths",
      ]),
    );

    const warranty = orderCreateSchema.parse({
      ...base,
      type: "WARRANTY",
      purchaseReceipt: "B001-1",
      purchaseDate: "2026-01-10",
      warrantyMonths: "12",
    });
    expect(warranty.warranty).toEqual({
      purchaseReceipt: "B001-1",
      purchaseDate: "2026-01-10",
      warrantyMonths: 12,
      warrantyException: false,
    });
  });
});

describe("envío a la marca (HU-18)", () => {
  it("pide el STA y la fecha de envío", () => {
    const result = staShipmentSchema.safeParse({ staName: " ", staSentAt: "" });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(fieldErrorsFromZod(result.error)).toEqual({
      staName: "Escribe el nombre del servicio técnico autorizado.",
      staSentAt: "Escribe la fecha de envío.",
    });
  });

  it("la fecha no puede ser posterior a hoy en Lima", () => {
    vi.useFakeTimers();
    // 23:30 del 04/12 en Lima = 05/12 en UTC.
    vi.setSystemTime(new Date("2026-12-05T04:30:00Z"));
    try {
      expect(
        staShipmentSchema.safeParse({
          staName: "Servitec",
          staSentAt: "2026-12-04",
        }).success,
      ).toBe(true);
      expect(
        staShipmentSchema.safeParse({
          staName: "Servitec",
          staSentAt: "2026-12-05",
        }).success,
      ).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("el filtro ignora valores desconocidos", () => {
    expect(orderFiltersSchema.parse({ shipment: "en-la-marca" })).toEqual({
      shipment: "en-la-marca",
    });
    expect(orderFiltersSchema.parse({ shipment: "otra" }).shipment).toBe(
      undefined,
    );
  });
});

describe("respuesta de la marca (HU-19)", () => {
  it("pide la resolución (solo las dos de la HU-19) y la fecha de retorno", () => {
    const result = staReturnSchema.safeParse({
      resolution: "CREDIT_NOTE",
      returnedAt: "",
    });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(fieldErrorsFromZod(result.error)).toEqual({
      resolution: "Elige la respuesta de la marca.",
      returnedAt: "Escribe la fecha de retorno.",
    });
  });

  it("la fecha de retorno no puede ser posterior a hoy en Lima", () => {
    vi.useFakeTimers();
    // 23:30 del 04/12 en Lima = 05/12 en UTC.
    vi.setSystemTime(new Date("2026-12-05T04:30:00Z"));
    try {
      const parse = (returnedAt: string) =>
        staReturnSchema.safeParse({ resolution: "USER_FAULT", returnedAt })
          .success;
      expect(parse("2026-12-04")).toBe(true);
      expect(parse("2026-12-05")).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("falla de usuario con la gestión del STA", () => {
  const parse = (managementFee: unknown) =>
    staUserFaultSchema.safeParse({
      resolution: "USER_FAULT",
      returnedAt: "2026-12-01",
      managementFee,
    });

  it("pide la gestión en céntimos; S/ 0 la exonera", () => {
    expect(parse("80")).toMatchObject({
      success: true,
      data: { managementFee: 8000 },
    });
    expect(parse("0")).toMatchObject({
      success: true,
      data: { managementFee: 0 },
    });
  });

  it.each([
    ["", STA_MANAGEMENT_REQUIRED],
    [undefined, STA_MANAGEMENT_REQUIRED],
    ["-5", "El monto no puede ser negativo."],
  ])("rechaza %j", (managementFee, error) => {
    const result = parse(managementFee);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(fieldErrorsFromZod(result.error)).toEqual({ managementFee: error });
  });
});

describe("cotización externa de la marca (HU-28)", () => {
  const parse = (amount: unknown, managementFee: unknown = "50") =>
    staExternalQuoteSchema.safeParse({ amount, managementFee });

  it("convierte el monto y la gestión a céntimos", () => {
    expect(parse(" 350.5 ")).toEqual({
      success: true,
      data: { amount: 35050, managementFee: 5000 },
    });
    expect(parse("1200", "0")).toEqual({
      success: true,
      data: { amount: 120000, managementFee: 0 },
    });
  });

  it("pide la gestión", () => {
    const result = parse("350", "");
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(fieldErrorsFromZod(result.error)).toEqual({
      managementFee: STA_MANAGEMENT_REQUIRED,
    });
  });

  it.each([
    ["", STA_QUOTE_REQUIRED],
    [undefined, STA_QUOTE_REQUIRED],
    ["0", STA_QUOTE_NOT_POSITIVE],
    ["0.00", STA_QUOTE_NOT_POSITIVE],
    ["-10", "El monto no puede ser negativo."],
    [
      "10.555",
      "Ingresa un monto válido, con hasta 2 decimales (por ejemplo, 35.50).",
    ],
  ])("rechaza %j", (amount, error) => {
    const result = parse(amount);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(fieldErrorsFromZod(result.error)).toEqual({ amount: error });
  });
});

describe("nota de crédito de la marca (HU-29)", () => {
  const errors = (input: Record<string, unknown>) => {
    const result = staCreditNoteSchema.safeParse(input);
    if (result.success) throw new Error("se esperaba un error");
    return fieldErrorsFromZod(result.error);
  };

  it("canje: pide la descripción del producto", () => {
    expect(
      staCreditNoteSchema.parse({
        creditNoteType: "PRODUCT_EXCHANGE",
        product: "  Laptop HP 15 equivalente ",
        balance: "",
      }),
    ).toEqual({
      creditNoteType: "PRODUCT_EXCHANGE",
      product: "Laptop HP 15 equivalente",
    });
    expect(
      errors({ creditNoteType: "PRODUCT_EXCHANGE", product: " " }),
    ).toEqual({ product: CREDIT_NOTE_PRODUCT_REQUIRED });
    expect(
      errors({ creditNoteType: "PRODUCT_EXCHANGE", product: "x".repeat(201) }),
    ).toEqual({ product: "Máximo 200 caracteres." });
  });

  it("saldo a favor: pide un monto mayor a S/ 0, en céntimos", () => {
    expect(
      staCreditNoteSchema.parse({
        creditNoteType: "CREDIT_BALANCE",
        product: "",
        balance: "1200.5",
      }),
    ).toEqual({ creditNoteType: "CREDIT_BALANCE", balance: 120050 });
    expect(errors({ creditNoteType: "CREDIT_BALANCE", balance: "" })).toEqual({
      balance: CREDIT_NOTE_AMOUNT_REQUIRED,
    });
    expect(errors({ creditNoteType: "CREDIT_BALANCE", balance: "0" })).toEqual({
      balance: CREDIT_NOTE_AMOUNT_NOT_POSITIVE,
    });
  });

  it("pide elegir cómo se aplica", () => {
    expect(errors({ creditNoteType: "", product: "x" })).toEqual({
      creditNoteType: CREDIT_NOTE_TYPE_REQUIRED,
    });
    expect(errors({ creditNoteType: "REFUND" })).toEqual({
      creditNoteType: CREDIT_NOTE_TYPE_REQUIRED,
    });
  });
});

describe("reingreso por garantía de servicio (HU-30)", () => {
  it.each([
    ["TRU-000123", "TRU-000123"],
    [" tru-123 ", "TRU-000123"],
    ["chi000045", "CHI-000045"],
  ])("busca el número %j como %s", (query, number) => {
    expect(reentrySearchSchema.parse(query)).toEqual({
      kind: "number",
      number,
    });
  });

  it("busca por DNI o RUC", () => {
    expect(reentrySearchSchema.parse("70451238")).toEqual({
      kind: "document",
      documentNumber: "70451238",
    });
    expect(reentrySearchSchema.parse("20601030013")).toEqual({
      kind: "document",
      documentNumber: "20601030013",
    });
  });

  it.each(["", "Carla", "1234567", "TR-000123", "TRU-0001234"])(
    "rechaza %j",
    (query) => {
      const result = reentrySearchSchema.safeParse(query);
      expect(result.success).toBe(false);
      if (result.success) return;
      expect(result.error.issues[0]?.message).toBe(REENTRY_SEARCH_INVALID);
    },
  );

  const reentry = {
    reportedFault: " Vuelve a no cargar ",
    accessories: ["CHARGER"],
    accessoriesOther: "funda",
    physicalConditions: [],
    physicalNotes: "",
  };

  it("pide la falla; 'Otros' solo se guarda si se marcó", () => {
    expect(orderReentrySchema.parse(reentry)).toEqual({
      reportedFault: "Vuelve a no cargar",
      accessories: ["CHARGER"],
      accessoriesOther: null,
      physicalConditions: [],
      physicalNotes: null,
    });
    const result = orderReentrySchema.safeParse({
      ...reentry,
      reportedFault: "",
      accessories: ["OTHER"],
      accessoriesOther: "",
    });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(fieldErrorsFromZod(result.error)).toEqual({
      reportedFault: "Describe la falla reportada.",
      accessoriesOther: "Indica qué otros accesorios deja.",
    });
  });

  it("el ADMIN_GENERAL debe elegir la sucursal", () => {
    const result = orderReentryWithBranchSchema.safeParse(reentry);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(fieldErrorsFromZod(result.error)).toEqual({
      branchId: "Elige la sucursal.",
    });
  });
});
