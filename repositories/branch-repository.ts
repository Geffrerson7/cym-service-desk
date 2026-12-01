import { isUniqueViolation } from "@/db/errors";
import { prisma } from "@/db/prisma";
import type { BranchInput } from "@/lib/schemas/branch";

export function listBranchesWithStaffCount() {
  return prisma.branch.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      prefix: true,
      address: true,
      isActive: true,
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
      openingHours: true,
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
