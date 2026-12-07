import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@/services/auth";

const dashboardRepo = vi.hoisted(() => ({
  countActiveByStatus: vi.fn(),
  findActiveWithLastStatusChange: vi.fn(),
  findPaymentsSince: vi.fn(),
  findReceivedSince: vi.fn(),
  findDeliveredSince: vi.fn(),
  listTechnicianLoad: vi.fn(),
  findFinishedByTechnicianSince: vi.fn(),
}));
const orderRepo = vi.hoisted(() => ({ countOrders: vi.fn() }));
const branchRepo = vi.hoisted(() => ({ listBranchOptions: vi.fn() }));
vi.mock("@/repositories/dashboard-repository", () => dashboardRepo);
vi.mock("@/repositories/order-repository", () => orderRepo);
vi.mock("@/repositories/branch-repository", () => branchRepo);

const {
  bucketIndex,
  dashboardPeriods,
  getDashboardAccess,
  getDashboardPayments,
  getDashboardPending,
  getDashboardStale,
  getDashboardStatuses,
  getDashboardTechnicians,
  getTechnicianFinished,
  getTechnicianFocus,
  DASHBOARD_ADMIN_ONLY,
  DASHBOARD_TECHNICIAN_ONLY,
  getDashboardTrend,
  parseTrendPeriod,
  trendBuckets,
} = await import("@/services/dashboard");

const general: SessionUser = {
  id: "admin",
  name: "Dueño",
  email: "duenio@cym.pe",
  role: "ADMIN_GENERAL",
  branchId: null,
  branchName: null,
  avatarUrl: null,
};
const demo: SessionUser = { ...general, id: "demo", role: "DEMO" };
const branchAdmin: SessionUser = {
  ...general,
  id: "recepcion",
  role: "ADMIN_SUCURSAL",
  branchId: "b1",
  branchName: "Trujillo Centro",
};

const decimal = (value: number) => ({
  toFixed: (digits: number) => value.toFixed(digits),
});

// Jueves 10/12/2026 a las 23:30 en Lima (ya viernes 11 en UTC).
const now = new Date("2026-12-11T04:30:00Z");

describe("períodos del panel en hora de Lima", () => {
  it("hoy, semana desde el lunes y mes de las tarjetas de cobro", () => {
    expect(dashboardPeriods("2026-12-10")).toEqual({
      today: "2026-12-10",
      weekStart: "2026-12-07",
      monthStart: "2026-12-01",
    });
    // El domingo sigue en la semana que empezó el lunes anterior.
    expect(dashboardPeriods("2026-12-13").weekStart).toBe("2026-12-07");
    expect(dashboardPeriods("2026-12-14").weekStart).toBe("2026-12-14");
  });

  it("período de la URL: 7 días, 8 semanas (por defecto) o 12 meses", () => {
    expect(parseTrendPeriod("7d")).toBe("7d");
    expect(parseTrendPeriod("12m")).toBe("12m");
    expect(parseTrendPeriod(undefined)).toBe("8s");
    expect(parseTrendPeriod("30d")).toBe("8s");
  });

  it("últimos 7 días: un tramo por día, hasta hoy", () => {
    const buckets = trendBuckets("2026-12-10", "7d");
    expect(buckets).toHaveLength(7);
    expect(buckets[0]).toEqual({
      start: "2026-12-04",
      end: "2026-12-05",
      label: "04/12",
      longLabel: "04/12/2026",
    });
    expect(buckets[6]).toMatchObject({ start: "2026-12-10", label: "10/12" });
  });

  it("últimas 8 semanas: un tramo por semana desde el lunes", () => {
    const buckets = trendBuckets("2026-12-10", "8s");
    expect(buckets.map((bucket) => bucket.start)).toEqual([
      "2026-10-19",
      "2026-10-26",
      "2026-11-02",
      "2026-11-09",
      "2026-11-16",
      "2026-11-23",
      "2026-11-30",
      "2026-12-07",
    ]);
    expect(buckets[7]).toMatchObject({
      end: "2026-12-14",
      label: "07/12",
      longLabel: "Semana del 07/12/2026",
    });
  });

  it("últimos 12 meses: un tramo por mes, cruzando el año", () => {
    const buckets = trendBuckets("2027-01-15", "12m");
    expect(buckets[0]).toEqual({
      start: "2026-02-01",
      end: "2026-03-01",
      label: "feb",
      longLabel: "febrero de 2026",
    });
    expect(buckets[11]).toMatchObject({
      start: "2027-01-01",
      end: "2027-02-01",
      label: "ene",
      longLabel: "enero de 2027",
    });
  });

  it("ubica cada día en su tramo", () => {
    const weeks = trendBuckets("2026-12-10", "8s");
    expect(bucketIndex("2026-12-07", weeks)).toBe(7);
    expect(bucketIndex("2026-12-06", weeks)).toBe(6);
    expect(bucketIndex("2026-10-19", weeks)).toBe(0);
    expect(bucketIndex("2026-10-18", weeks)).toBe(-1);
    expect(bucketIndex("2026-12-14", weeks)).toBe(-1);
  });
});

describe("panel del administrador general por bloques (HU-36)", () => {
  /** Acceso del administrador general, con o sin sucursal. */
  async function accessFor(branchId: string | undefined) {
    const access = await getDashboardAccess(general, branchId);
    if (!access) throw new Error("se esperaba acceso");
    return access;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    branchRepo.listBranchOptions.mockResolvedValue([
      { id: "b1", name: "Trujillo Centro", isActive: true },
      { id: "b2", name: "Chimbote", isActive: true },
    ]);
    dashboardRepo.countActiveByStatus.mockResolvedValue([
      { status: "EN_DIAGNOSTICO", _count: { _all: 2 } },
      { status: "LISTO_PARA_ENTREGA", _count: { _all: 5 } },
    ]);
    dashboardRepo.findActiveWithLastStatusChange.mockResolvedValue([
      {
        id: "o1",
        number: "TRU-000001",
        status: "EN_REPARACION",
        receivedAt: new Date("2026-11-20T15:00:00Z"),
        branch: { name: "Trujillo Centro" },
        // Hace 5 días.
        events: [{ createdAt: new Date("2026-12-06T04:30:00Z") }],
      },
      {
        id: "o2",
        number: "TRU-000002",
        status: "EN_DIAGNOSTICO",
        receivedAt: new Date("2026-12-01T15:00:00Z"),
        branch: { name: "Trujillo Centro" },
        // Justo 3 días: todavía no cuenta (más de 3).
        events: [{ createdAt: new Date("2026-12-08T04:30:00Z") }],
      },
      {
        id: "o3",
        number: "CHI-000001",
        status: "INGRESADO",
        // Sin cambios de estado: cuenta desde el ingreso (hace 9 días).
        receivedAt: new Date("2026-12-02T04:30:00Z"),
        branch: { name: "Chimbote" },
        events: [],
      },
    ]);
    dashboardRepo.findPaymentsSince.mockResolvedValue([
      {
        // 23:00 del 10/12 en Lima: hoy.
        paidAt: new Date("2026-12-11T04:00:00Z"),
        paidAmount: decimal(100),
        paymentMethod: "CASH",
        paidBranch: { id: "b1", name: "Trujillo Centro" },
      },
      {
        // Lunes 07/12: esta semana.
        paidAt: new Date("2026-12-07T15:00:00Z"),
        paidAmount: decimal(50),
        paymentMethod: "YAPE_PLIN",
        paidBranch: { id: "b2", name: "Chimbote" },
      },
      {
        // 02/12: este mes, otra semana.
        paidAt: new Date("2026-12-02T15:00:00Z"),
        paidAmount: decimal(30),
        paymentMethod: "CASH",
        paidBranch: { id: "b1", name: "Trujillo Centro" },
      },
      {
        // 30/11 a las 23:30 en Lima (ya 01/12 en UTC): mes anterior.
        paidAt: new Date("2026-12-01T04:30:00Z"),
        paidAmount: decimal(70),
        paymentMethod: null,
        paidBranch: { id: "b1", name: "Trujillo Centro" },
      },
    ]);
    dashboardRepo.findReceivedSince.mockResolvedValue([
      { receivedAt: new Date("2026-12-08T15:00:00Z") },
      { receivedAt: new Date("2026-12-09T15:00:00Z") },
      { receivedAt: new Date("2026-11-25T15:00:00Z") },
    ]);
    dashboardRepo.findDeliveredSince.mockResolvedValue([
      { deliveredAt: new Date("2026-12-10T15:00:00Z") },
    ]);
    orderRepo.countOrders.mockResolvedValue(1);
  });

  it("administrador general y DEMO: todas las sucursales o la elegida, si existe", async () => {
    await expect(getDashboardAccess(demo, undefined)).resolves.toEqual({
      branchId: null,
      branchName: null,
      scope: {},
      canChooseBranch: true,
      audience: "admin",
      branches: [
        { id: "b1", name: "Trujillo Centro" },
        { id: "b2", name: "Chimbote" },
      ],
    });
    await expect(getDashboardAccess(general, "b2")).resolves.toMatchObject({
      branchId: "b2",
      branchName: "Chimbote",
      scope: { branchId: "b2" },
    });
    await expect(getDashboardAccess(general, "zzz")).resolves.toMatchObject({
      branchId: null,
      scope: {},
    });
  });

  it("administrador de sucursal: siempre la suya, sin filtro aunque la URL pida otra (HU-37)", async () => {
    await expect(getDashboardAccess(branchAdmin, "b2")).resolves.toEqual({
      branchId: "b1",
      branchName: "Trujillo Centro",
      scope: { branchId: "b1" },
      canChooseBranch: false,
      branches: [],
      audience: "admin",
    });
    expect(branchRepo.listBranchOptions).not.toHaveBeenCalled();
    await expect(
      getDashboardAccess({ ...branchAdmin, branchId: null }, undefined),
    ).resolves.toBeNull();
  });

  it("administrador de sucursal: cuenta solo su sucursal y los enlaces no llevan sucursal (HU-37, criterios 1, 2 y 5)", async () => {
    const access = await getDashboardAccess(branchAdmin, undefined);
    if (!access) throw new Error("se esperaba acceso");
    const pending = await getDashboardPending(access);
    expect(pending[0].href).toBe("/ordenes?cotizacion=por-registrar");
    expect(orderRepo.countOrders).toHaveBeenCalledWith(
      { branchId: "b1" },
      { quote: "por-registrar" },
    );
    const statuses = await getDashboardStatuses(access);
    expect(statuses[0].href).toBe("/ordenes?estado=LISTO_PARA_ENTREGA");
    expect(dashboardRepo.countActiveByStatus).toHaveBeenCalledWith(
      { branchId: "b1" },
      expect.any(Array),
    );
    await getDashboardPayments(access, now);
    expect(dashboardRepo.findPaymentsSince).toHaveBeenCalledWith(
      { branchId: "b1" },
      expect.any(Date),
    );
  });

  it("carga de los técnicos de la sucursal, del más cargado al menos (HU-37, criterio 3)", async () => {
    dashboardRepo.listTechnicianLoad.mockResolvedValue([
      { id: "t1", name: "Luis", activeOrders: 2, priorityOrders: 1 },
      { id: "t2", name: "Ana", activeOrders: 5, priorityOrders: 0 },
      { id: "t3", name: "Bruno", activeOrders: 2, priorityOrders: 0 },
    ]);
    const access = await getDashboardAccess(branchAdmin, undefined);
    if (!access) throw new Error("se esperaba acceso");
    await expect(getDashboardTechnicians(access)).resolves.toEqual([
      { id: "t2", name: "Ana", activeOrders: 5, priorityOrders: 0 },
      { id: "t3", name: "Bruno", activeOrders: 2, priorityOrders: 0 },
      { id: "t1", name: "Luis", activeOrders: 2, priorityOrders: 1 },
    ]);
    expect(dashboardRepo.listTechnicianLoad).toHaveBeenCalledWith(
      "b1",
      expect.any(Array),
    );
    // Con todas las sucursales no hay una carga que mostrar.
    await expect(
      getDashboardTechnicians(await accessFor(undefined)),
    ).resolves.toBeNull();
  });

  it("estados con enlaces al listado filtrado (criterio 1)", async () => {
    const access = await accessFor(undefined);
    await expect(getDashboardStatuses(access)).resolves.toEqual([
      {
        status: "LISTO_PARA_ENTREGA",
        label: "Listo para entrega",
        count: 5,
        href: "/ordenes?estado=LISTO_PARA_ENTREGA",
      },
      expect.objectContaining({
        status: "EN_DIAGNOSTICO",
        count: 2,
        href: "/ordenes?estado=EN_DIAGNOSTICO",
      }),
    ]);
  });

  it("acciones pendientes con su enlace; con sucursal, la conservan (criterio 2)", async () => {
    const all = await getDashboardPending(await accessFor(undefined));
    expect(all.map((item) => item.href)).toEqual([
      "/ordenes?cotizacion=por-registrar",
      "/ordenes?envio=por-enviar",
      "/ordenes?cotizacion=esperando-cliente",
      "/ordenes?estado=LISTO_PARA_ENTREGA",
      "/ordenes?estado=LISTO_ENTREGA_GARANTIA",
    ]);
    expect(orderRepo.countOrders).toHaveBeenCalledWith(
      {},
      { quote: "por-registrar" },
    );

    const branch = await getDashboardPending(await accessFor("b2"));
    expect(branch[0].href).toBe(
      "/ordenes?cotizacion=por-registrar&sucursal=b2",
    );
    expect(orderRepo.countOrders).toHaveBeenLastCalledWith(
      { branchId: "b2" },
      { status: "LISTO_ENTREGA_GARANTIA" },
    );
  });

  it("estancadas: más de 3 días sin cambiar de estado, la más antigua primero (criterio 2)", async () => {
    const stale = await getDashboardStale(await accessFor(undefined), now);
    expect(stale).toEqual({
      total: 2,
      orders: [
        expect.objectContaining({ number: "CHI-000001", days: 9 }),
        expect.objectContaining({
          number: "TRU-000001",
          days: 5,
          statusLabel: "En reparación",
        }),
      ],
    });
  });

  it("cobrado hoy, en la semana y en el mes según el día en Lima (criterio 3)", async () => {
    const payments = await getDashboardPayments(
      await accessFor(undefined),
      now,
    );
    expect(payments).toEqual({
      todayCents: 10000,
      weekCents: 15000,
      monthCents: 18000,
      byMethod: [
        { label: "Efectivo", cents: 13000 },
        { label: "Yape / Plin", cents: 5000 },
      ],
      byBranch: [
        { name: "Trujillo Centro", cents: 13000 },
        { name: "Chimbote", cents: 5000 },
      ],
    });
    // Desde el 01/12 a las 00:00 en Lima (la semana empieza el 07/12).
    expect(dashboardRepo.findPaymentsSince).toHaveBeenCalledWith(
      {},
      new Date("2026-12-01T05:00:00Z"),
    );
  });

  it("la semana que empezó el mes anterior también se cuenta entera", async () => {
    // Miércoles 02/12/2026: la semana empezó el lunes 30/11.
    await getDashboardPayments(
      await accessFor(undefined),
      new Date("2026-12-02T15:00:00Z"),
    );
    expect(dashboardRepo.findPaymentsSince).toHaveBeenCalledWith(
      {},
      new Date("2026-11-30T05:00:00Z"),
    );
  });

  it("8 semanas con ingresadas, entregadas y cobrado (criterio 4)", async () => {
    const trend = await getDashboardTrend(
      await accessFor(undefined),
      "8s",
      now,
    );
    expect(trend.period).toBe("8s");
    expect(trend.buckets).toHaveLength(8);
    expect(trend.buckets[7]).toEqual({
      label: "07/12",
      longLabel: "Semana del 07/12/2026",
      received: 2,
      delivered: 1,
      paidCents: 15000,
    });
    // 30/11 a las 23:30 en Lima cae en la semana del lunes 30/11.
    expect(trend.buckets[6]).toEqual({
      label: "30/11",
      longLabel: "Semana del 30/11/2026",
      received: 0,
      delivered: 0,
      paidCents: 10000,
    });
    expect(trend.buckets[5]).toMatchObject({ received: 1 });
  });

  it("12 meses: agrupa por mes y pide los datos desde el primer mes", async () => {
    const trend = await getDashboardTrend(
      await accessFor(undefined),
      "12m",
      now,
    );
    expect(trend.buckets).toHaveLength(12);
    expect(trend.buckets[11]).toEqual({
      label: "dic",
      longLabel: "diciembre de 2026",
      received: 2,
      delivered: 1,
      paidCents: 18000,
    });
    // Noviembre: el ingreso del 25/11 y el cobro del 30/11 a las 23:30 en Lima.
    expect(trend.buckets[10]).toMatchObject({
      label: "nov",
      received: 1,
      paidCents: 7000,
    });
    // Desde el 01/01/2026 a las 00:00 en Lima.
    expect(dashboardRepo.findReceivedSince).toHaveBeenCalledWith(
      {},
      new Date("2026-01-01T05:00:00Z"),
    );
  });

  it("7 días: agrupa por día", async () => {
    const trend = await getDashboardTrend(
      await accessFor(undefined),
      "7d",
      now,
    );
    expect(trend.buckets.map((bucket) => bucket.label)).toEqual([
      "04/12",
      "05/12",
      "06/12",
      "07/12",
      "08/12",
      "09/12",
      "10/12",
    ]);
    // Hoy (10/12): el cobro de las 23:00 y la entrega.
    expect(trend.buckets[6]).toMatchObject({
      delivered: 1,
      paidCents: 10000,
    });
  });
});

describe("panel del técnico (HU-38)", () => {
  const technician: SessionUser = {
    ...general,
    id: "t1",
    name: "Luis Técnico",
    role: "TECNICO",
    branchId: "b1",
    branchName: "Trujillo Centro",
  };

  async function technicianAccess() {
    const access = await getDashboardAccess(technician, "b2");
    if (!access) throw new Error("se esperaba acceso");
    return access;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    dashboardRepo.countActiveByStatus.mockResolvedValue([
      { status: "EN_REPARACION", _count: { _all: 3 } },
    ]);
    dashboardRepo.findActiveWithLastStatusChange.mockResolvedValue(
      Array.from({ length: 7 }, (_, index) => ({
        id: `o${index}`,
        number: `TRU-00000${index}`,
        status: "EN_DIAGNOSTICO",
        // La 0 es la más antigua (10 días); cada una, un día menos.
        receivedAt: new Date(now.getTime() - (10 - index) * 86_400_000),
        isPriority: index === 3,
        branch: { name: "Trujillo Centro" },
        events: [],
      })),
    );
  });

  it("solo sus órdenes asignadas, sin elegir sucursal aunque la URL lo pida", async () => {
    await expect(technicianAccess()).resolves.toEqual({
      branchId: null,
      branchName: "Trujillo Centro",
      scope: { technicianId: "t1" },
      canChooseBranch: false,
      branches: [],
      audience: "technician",
    });
    expect(branchRepo.listBranchOptions).not.toHaveBeenCalled();
  });

  it("sus órdenes por estado abren su listado filtrado en vista de lista (criterio 1)", async () => {
    const statuses = await getDashboardStatuses(await technicianAccess());
    expect(statuses).toEqual([
      expect.objectContaining({
        status: "EN_REPARACION",
        count: 3,
        href: "/ordenes?estado=EN_REPARACION&vista=lista",
      }),
    ]);
    expect(dashboardRepo.countActiveByStatus).toHaveBeenCalledWith(
      { technicianId: "t1" },
      expect.any(Array),
    );
  });

  it("primero los reingresos con prioridad y luego sus 5 más antiguas, con los días (criterio 2)", async () => {
    const focus = await getTechnicianFocus(await technicianAccess(), now);
    expect(focus.priority).toEqual([
      {
        id: "o3",
        number: "TRU-000003",
        statusLabel: "En diagnóstico",
        days: 7,
      },
    ]);
    expect(focus.oldest.map((order) => [order.number, order.days])).toEqual([
      ["TRU-000000", 10],
      ["TRU-000001", 9],
      ["TRU-000002", 8],
      ["TRU-000004", 6],
      ["TRU-000005", 5],
    ]);
  });

  it("las que terminó hoy, en la semana y en el mes, en hora de Lima (criterio 3)", async () => {
    dashboardRepo.findFinishedByTechnicianSince.mockResolvedValue([
      // 23:00 del 10/12 en Lima (ya 11/12 en UTC): hoy.
      { createdAt: new Date("2026-12-11T04:00:00Z") },
      // Lunes 07/12: esta semana.
      { createdAt: new Date("2026-12-07T15:00:00Z") },
      // 02/12: este mes.
      { createdAt: new Date("2026-12-02T15:00:00Z") },
      // 30/11 a las 23:30 en Lima: mes anterior.
      { createdAt: new Date("2026-12-01T04:30:00Z") },
    ]);
    const finished = await getTechnicianFinished(
      await technicianAccess(),
      "8s",
      now,
    );
    expect(finished).toMatchObject({
      todayCount: 1,
      weekCount: 2,
      monthCount: 3,
    });
    expect(finished.trend.buckets).toHaveLength(8);
    expect(finished.trend.buckets[7]).toEqual({
      label: "07/12",
      longLabel: "Semana del 07/12/2026",
      finished: 2,
    });
    expect(finished.trend.buckets[6]).toMatchObject({ finished: 2 });
    // Solo los eventos de este técnico, desde el inicio del gráfico.
    expect(dashboardRepo.findFinishedByTechnicianSince).toHaveBeenCalledWith(
      "t1",
      new Date("2026-10-19T05:00:00Z"),
    );
  });

  it("nunca ve montos ni los bloques de administración (criterio 4)", async () => {
    const access = await technicianAccess();
    await expect(getDashboardPayments(access, now)).rejects.toThrow(
      DASHBOARD_ADMIN_ONLY,
    );
    await expect(getDashboardTrend(access, "8s", now)).rejects.toThrow(
      DASHBOARD_ADMIN_ONLY,
    );
    await expect(getDashboardPending(access)).rejects.toThrow(
      DASHBOARD_ADMIN_ONLY,
    );
    await expect(getDashboardTechnicians(access)).rejects.toThrow(
      DASHBOARD_ADMIN_ONLY,
    );
    expect(dashboardRepo.findPaymentsSince).not.toHaveBeenCalled();
  });

  it("los bloques del técnico no son para los administradores", async () => {
    const admin = await getDashboardAccess(general, undefined);
    if (!admin) throw new Error("se esperaba acceso");
    await expect(getTechnicianFocus(admin, now)).rejects.toThrow(
      DASHBOARD_TECHNICIAN_ONLY,
    );
    await expect(getTechnicianFinished(admin, "8s", now)).rejects.toThrow(
      DASHBOARD_TECHNICIAN_ONLY,
    );
  });
});
