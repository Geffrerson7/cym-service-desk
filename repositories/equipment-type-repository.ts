import { prisma } from "@/db/prisma";

/** Lista estandarizada de tipos de equipo (HU-06), en el orden configurado. */
export function listActiveEquipmentTypes() {
  return prisma.equipmentType.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });
}

export function findEquipmentType(id: string) {
  return prisma.equipmentType.findUnique({
    where: { id },
    select: { id: true, name: true, isActive: true },
  });
}
