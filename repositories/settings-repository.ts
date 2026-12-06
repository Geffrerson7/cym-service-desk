import { prisma } from "@/db/prisma";

/** Registro único de la configuración global (lo crea el seed). */
const SETTINGS_ID = 1;

/** Tarifas globales vigentes. null si el seed no creó la configuración. */
export function findTariffs() {
  return prisma.settings.findUnique({
    where: { id: SETTINGS_ID },
    select: {
      minDiagnosisFee: true,
      managementFee: true,
      serviceWarrantyDays: true,
      updatedAt: true,
    },
  });
}

/**
 * Guarda las tarifas y su entrada en el historial en la misma transacción,
 * solo si nadie las cambió desde que se leyeron (`expectedUpdatedAt`).
 * Devuelve false si cambiaron entretanto.
 */
export function updateTariffs(data: {
  actorId: string;
  expectedUpdatedAt: Date;
  /** Montos como texto de Decimal(10, 2), por ejemplo "35.00". */
  minDiagnosisFee: string;
  managementFee: string;
  serviceWarrantyDays: number;
  detail: string;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.settings.updateMany({
      where: { id: SETTINGS_ID, updatedAt: data.expectedUpdatedAt },
      data: {
        minDiagnosisFee: data.minDiagnosisFee,
        managementFee: data.managementFee,
        serviceWarrantyDays: data.serviceWarrantyDays,
      },
    });
    if (count === 0) return false;

    await tx.settingsChange.create({
      data: {
        type: "TARIFFS_UPDATED",
        actorId: data.actorId,
        detail: data.detail,
      },
    });
    return true;
  });
}

/** Últimos cambios de tarifas, del más reciente al más antiguo. */
export function listRecentTariffChanges(take: number) {
  return prisma.settingsChange.findMany({
    where: { type: "TARIFFS_UPDATED" },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
    select: {
      id: true,
      detail: true,
      createdAt: true,
      actor: { select: { name: true } },
    },
  });
}
