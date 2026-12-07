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

// ── Marca (HU-34) ───────────────────────────────────────────────

/** Logo, ícono y si se muestra el nombre. null si el seed no creó la configuración. */
export function findBrand() {
  return prisma.settings.findUnique({
    where: { id: SETTINGS_ID },
    select: { logoPublicId: true, iconPublicId: true, showBrandName: true },
  });
}

/**
 * Cambia el logo (o lo quita con null para volver al predeterminado) y
 * registra el cambio en la misma transacción. Devuelve el public_id anterior
 * para borrarlo de Cloudinary, o undefined si falta la configuración.
 */
export function replaceLogo(data: {
  actorId: string;
  logoPublicId: string | null;
  detail: string;
}): Promise<{ previous: string | null } | undefined> {
  return prisma.$transaction(async (tx) => {
    const current = await tx.settings.findUnique({
      where: { id: SETTINGS_ID },
      select: { logoPublicId: true },
    });
    if (!current) return undefined;
    await tx.settings.update({
      where: { id: SETTINGS_ID },
      data: { logoPublicId: data.logoPublicId },
    });
    await tx.settingsChange.create({
      data: {
        type: data.logoPublicId ? "LOGO_UPDATED" : "LOGO_RESTORED",
        actorId: data.actorId,
        detail: data.detail,
      },
    });
    return { previous: current.logoPublicId };
  });
}

/**
 * Muestra u oculta el nombre junto al logo y lo registra. Devuelve false si
 * ya tenía ese valor (no escribe nada).
 */
export function updateShowBrandName(data: {
  actorId: string;
  showBrandName: boolean;
  detail: string;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.settings.updateMany({
      where: { id: SETTINGS_ID, showBrandName: !data.showBrandName },
      data: { showBrandName: data.showBrandName },
    });
    if (count === 0) return false;
    await tx.settingsChange.create({
      data: {
        type: "BRAND_NAME_TOGGLED",
        actorId: data.actorId,
        detail: data.detail,
      },
    });
    return true;
  });
}

/** Últimos cambios de la marca, del más reciente al más antiguo. */
export function listRecentBrandChanges(take: number) {
  return prisma.settingsChange.findMany({
    where: { type: { not: "TARIFFS_UPDATED" } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
    select: {
      id: true,
      type: true,
      detail: true,
      createdAt: true,
      actor: { select: { name: true } },
    },
  });
}
