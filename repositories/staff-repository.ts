import { randomUUID } from "node:crypto";

import { isUniqueViolation } from "@/db/errors";
import { prisma } from "@/db/prisma";
import type { OrderStatus } from "@/generated/prisma/enums";
import type {
  StaffFilters,
  StaffRole,
  StaffUpdateInput,
} from "@/lib/schemas/staff";

const STAFF_ROLES: StaffRole[] = ["ADMIN_SUCURSAL", "TECNICO"];

function staffWhere(filters: StaffFilters) {
  return {
    role: filters.role ?? { in: STAFF_ROLES },
    ...(filters.branchId ? { branchId: filters.branchId } : {}),
  };
}

export function countStaff(filters: StaffFilters) {
  return prisma.user.count({ where: staffWhere(filters) });
}

/** Una página del listado. Orden estable: activos primero, por nombre y por id. */
export function listStaff(
  filters: StaffFilters,
  page: { skip: number; take: number },
) {
  return prisma.user.findMany({
    where: staffWhere(filters),
    orderBy: [{ isActive: "desc" }, { name: "asc" }, { id: "asc" }],
    skip: page.skip,
    take: page.take,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      branchId: true,
      avatarPublicId: true,
      branch: { select: { name: true } },
    },
  });
}

export function findStaffMember(id: string) {
  return prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      branchId: true,
      branch: { select: { name: true } },
    },
  });
}

/** Números de las órdenes asignadas al técnico que no están en un estado final. */
export async function findActiveOrderNumbersForTechnician(
  technicianId: string,
  finalStatuses: readonly OrderStatus[],
): Promise<string[]> {
  const orders = await prisma.serviceOrder.findMany({
    where: { technicianId, status: { notIn: [...finalStatuses] } },
    orderBy: { number: "asc" },
    select: { number: true },
  });
  return orders.map((order) => order.number);
}

type NewStaffAccount = {
  name: string;
  email: string;
  role: StaffRole;
  branchId: string;
  passwordHash: string;
};

/**
 * Crea el usuario y su cuenta "credential" de Better Auth en una transacción.
 * Devuelve null si el correo ya existe (restricción única).
 */
export async function createStaffAccount(data: NewStaffAccount) {
  const userId = randomUUID();
  try {
    await prisma.$transaction([
      prisma.user.create({
        data: {
          id: userId,
          name: data.name,
          email: data.email,
          emailVerified: true,
          role: data.role,
          branchId: data.branchId,
        },
      }),
      prisma.account.create({
        data: {
          id: randomUUID(),
          userId,
          accountId: userId,
          providerId: "credential",
          password: data.passwordHash,
        },
      }),
    ]);
    return { id: userId };
  } catch (error) {
    if (isUniqueViolation(error)) return null;
    throw error;
  }
}

/**
 * Actualiza nombre, correo y rol. El correo vive solo en la tabla de usuarios
 * (Better Auth lo usa para iniciar sesión). Devuelve null si el correo ya existe.
 */
export async function updateStaffAccount(id: string, data: StaffUpdateInput) {
  try {
    return await prisma.user.update({
      where: { id },
      data: { name: data.name, email: data.email, role: data.role },
      select: { id: true },
    });
  } catch (error) {
    if (isUniqueViolation(error)) return null;
    throw error;
  }
}

/**
 * Cambia la contraseña de la cuenta "credential" de Better Auth y revoca todas
 * sus sesiones en la misma transacción. false si la cuenta no tiene contraseña.
 */
export async function resetStaffPassword(
  userId: string,
  passwordHash: string,
): Promise<boolean> {
  const [updated] = await prisma.$transaction([
    prisma.account.updateMany({
      where: { userId, providerId: "credential" },
      data: { password: passwordHash },
    }),
    prisma.session.deleteMany({ where: { userId } }),
  ]);
  return updated.count > 0;
}

export async function updateStaffBranch(id: string, branchId: string) {
  await prisma.user.update({ where: { id }, data: { branchId } });
}

/** Al desactivar, revoca todas las sesiones de la cuenta en la misma transacción. */
export async function setStaffActive(id: string, isActive: boolean) {
  if (isActive) {
    await prisma.user.update({ where: { id }, data: { isActive } });
    return;
  }
  await prisma.$transaction([
    prisma.user.update({ where: { id }, data: { isActive } }),
    prisma.session.deleteMany({ where: { userId: id } }),
  ]);
}

/** Órdenes activas: asignadas y en un estado no final. */
function activeOrdersFilter(finalStatuses: readonly OrderStatus[]) {
  return { where: { status: { notIn: [...finalStatuses] } } };
}

/**
 * Técnicos activos de una sucursal con su cantidad de órdenes activas, para
 * asignarles órdenes (HU-10 y HU-11, criterio 3).
 */
export async function listActiveTechnicians(
  branchId: string,
  finalStatuses: readonly OrderStatus[],
) {
  const technicians = await prisma.user.findMany({
    where: { role: "TECNICO", isActive: true, branchId },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      _count: { select: { assignedOrders: activeOrdersFilter(finalStatuses) } },
    },
  });
  return technicians.map(({ _count, ...technician }) => ({
    ...technician,
    activeOrders: _count.assignedOrders,
  }));
}

// ── Carga de trabajo de los técnicos (HU-11) ───────────────────

function workloadWhere(branchId: string | undefined) {
  return {
    role: "TECNICO" as const,
    isActive: true,
    ...(branchId ? { branchId } : {}),
  };
}

export function countActiveTechnicians(branchId: string | undefined) {
  return prisma.user.count({ where: workloadWhere(branchId) });
}

/** Una página de técnicos activos con su carga. Orden estable: sucursal, nombre e id. */
export async function listTechnicianWorkload(
  branchId: string | undefined,
  finalStatuses: readonly OrderStatus[],
  page: { skip: number; take: number },
) {
  const technicians = await prisma.user.findMany({
    where: workloadWhere(branchId),
    orderBy: [{ branch: { name: "asc" } }, { name: "asc" }, { id: "asc" }],
    skip: page.skip,
    take: page.take,
    select: {
      id: true,
      name: true,
      branch: { select: { name: true } },
      _count: { select: { assignedOrders: activeOrdersFilter(finalStatuses) } },
    },
  });
  return technicians.map(({ _count, ...technician }) => ({
    ...technician,
    activeOrders: _count.assignedOrders,
  }));
}

/** Un técnico con el total de sus órdenes activas (HU-11). */
export async function findTechnicianWithActiveCount(
  id: string,
  finalStatuses: readonly OrderStatus[],
) {
  const technician = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      role: true,
      isActive: true,
      branchId: true,
      branch: { select: { name: true } },
      _count: { select: { assignedOrders: activeOrdersFilter(finalStatuses) } },
    },
  });
  if (!technician) return null;
  const { _count, ...rest } = technician;
  return { ...rest, activeOrders: _count.assignedOrders };
}

/** Filtros de las órdenes de un técnico: estado y rango de ingreso [desde, antes de). */
export type TechnicianOrderQuery = {
  status?: OrderStatus;
  receivedFrom?: Date;
  receivedBefore?: Date;
};

function technicianOrdersWhere(
  technicianId: string,
  finalStatuses: readonly OrderStatus[],
  query: TechnicianOrderQuery,
) {
  return {
    technicianId,
    // Siempre solo activas: un estado final en el filtro no trae nada.
    status: {
      notIn: [...finalStatuses],
      ...(query.status ? { equals: query.status } : {}),
    },
    ...(query.receivedFrom || query.receivedBefore
      ? {
          receivedAt: {
            ...(query.receivedFrom ? { gte: query.receivedFrom } : {}),
            ...(query.receivedBefore ? { lt: query.receivedBefore } : {}),
          },
        }
      : {}),
  };
}

export function countTechnicianActiveOrders(
  technicianId: string,
  finalStatuses: readonly OrderStatus[],
  query: TechnicianOrderQuery,
) {
  return prisma.serviceOrder.count({
    where: technicianOrdersWhere(technicianId, finalStatuses, query),
  });
}

/**
 * Una página de las órdenes activas de un técnico, de la más antigua a la más
 * reciente (orden estable, termina en id).
 */
export function listTechnicianActiveOrders(
  technicianId: string,
  finalStatuses: readonly OrderStatus[],
  query: TechnicianOrderQuery,
  page: { skip: number; take: number },
) {
  return prisma.serviceOrder.findMany({
    where: technicianOrdersWhere(technicianId, finalStatuses, query),
    orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
    skip: page.skip,
    take: page.take,
    select: {
      id: true,
      number: true,
      status: true,
      receivedAt: true,
      isPriority: true,
      equipmentType: { select: { name: true } },
      brand: true,
      model: true,
    },
  });
}
