import { isUniqueViolation } from "@/db/errors";
import { prisma } from "@/db/prisma";
import type { BranchInput } from "@/lib/schemas/branch";

/** Filtro por nombre, sin distinguir mayúsculas ni minúsculas. */
function nameFilter(query: string | undefined) {
  return query
    ? { name: { contains: query, mode: "insensitive" as const } }
    : {};
}

export function countBranches(query?: string) {
  return prisma.branch.count({ where: nameFilter(query) });
}

/** Una página del listado. Orden estable: activas primero, por nombre y por id. */
export function listBranchesWithStaffCount(page: {
  skip: number;
  take: number;
  query?: string;
}) {
  return prisma.branch.findMany({
    where: nameFilter(page.query),
    orderBy: [{ isActive: "desc" }, { name: "asc" }, { id: "asc" }],
    skip: page.skip,
    take: page.take,
    select: {
      id: true,
      name: true,
      prefix: true,
      address: true,
      whatsapp: true,
      openingSchedule: true,
      isActive: true,
      orderCounter: true,
      _count: { select: { staff: true } },
    },
  });
}

/** Sucursales para selectores y filtros (activas primero). */
export function listBranchOptions() {
  return prisma.branch.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    select: { id: true, name: true, isActive: true },
  });
}

export function findBranchById(id: string) {
  return prisma.branch.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      prefix: true,
      address: true,
      whatsapp: true,
      openingSchedule: true,
      isActive: true,
    },
  });
}

export function findBranchIdByPrefix(prefix: string) {
  return prisma.branch.findUnique({ where: { prefix }, select: { id: true } });
}

export function countBranchOrders(branchId: string) {
  // Órdenes emitidas con el prefijo de la sucursal (el contador nunca baja).
  return prisma.branch
    .findUnique({ where: { id: branchId }, select: { orderCounter: true } })
    .then((branch) => branch?.orderCounter ?? 0);
}

/** Devuelve null si el prefijo ya existe (restricción única). */
export async function createBranch(data: BranchInput) {
  try {
    return await prisma.branch.create({ data, select: { id: true } });
  } catch (error) {
    if (isUniqueViolation(error)) return null;
    throw error;
  }
}

/** Devuelve null si el prefijo ya existe (restricción única). */
export async function updateBranch(id: string, data: BranchInput) {
  try {
    return await prisma.branch.update({
      where: { id },
      data,
      select: { id: true },
    });
  } catch (error) {
    if (isUniqueViolation(error)) return null;
    throw error;
  }
}

export async function setBranchActive(id: string, isActive: boolean) {
  await prisma.branch.update({ where: { id }, data: { isActive } });
}
