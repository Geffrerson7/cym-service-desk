// Tarifas globales (HU-25, punto 23 de docs/prompt-1.md): las mismas para
// todas las sucursales. Solo el ADMIN_GENERAL las cambia; DEMO solo lee.
// Se leen siempre de la base (sin "use cache"): un cambio se aplica en el
// siguiente cálculo de cobro de cualquier sucursal.

import { type ActionResult, fail, ok } from "@/lib/action-result";
import { centsToDecimalString, decimalToCents, formatPEN } from "@/lib/money";
import type { TariffsInput } from "@/lib/schemas/settings";
import * as settingsRepository from "@/repositories/settings-repository";
import type { SessionUser } from "@/services/auth";
import {
  canViewGlobalSettings,
  checkGlobalSettingsMutation,
} from "@/services/authorization";
import type { Tariffs } from "@/services/settlement";

export const TARIFFS_CHANGED =
  "La configuración cambió mientras editabas. Revisa los valores y vuelve a guardar.";
export const MISSING_SETTINGS =
  "Falta la configuración global. Ejecuta el seed (pnpm prisma db seed).";

/** Cuántos cambios recientes se muestran en Configuración > Tarifas. */
export const RECENT_CHANGES = 5;

export type GlobalTariffs = Tariffs & { serviceWarrantyDays: number };

type StoredTariffs = GlobalTariffs & { updatedAt: Date };

async function readStoredTariffs(): Promise<StoredTariffs> {
  const settings = await settingsRepository.findTariffs();
  // Sin el registro el sistema no puede cobrar: es un error de instalación.
  if (!settings) throw new Error(MISSING_SETTINGS);
  return {
    minDiagnosisFeeCents: decimalToCents(settings.minDiagnosisFee),
    managementFeeCents: decimalToCents(settings.managementFee),
    serviceWarrantyDays: settings.serviceWarrantyDays,
    updatedAt: settings.updatedAt,
  };
}

/**
 * Tarifas vigentes para los cálculos del servidor (liquidación y plazo de
 * garantía de servicio). No revisa permisos: la usan otros servicios.
 */
export async function getGlobalTariffs(): Promise<GlobalTariffs> {
  const stored = await readStoredTariffs();
  return {
    minDiagnosisFeeCents: stored.minDiagnosisFeeCents,
    managementFeeCents: stored.managementFeeCents,
    serviceWarrantyDays: stored.serviceWarrantyDays,
  };
}

export type TariffChange = {
  id: string;
  actorName: string;
  createdAt: Date;
  detail: string;
};

export type TariffSettingsView = {
  tariffs: GlobalTariffs;
  recentChanges: TariffChange[];
};

/** Pantalla de tarifas. null si el usuario no puede verla. */
export async function getTariffSettings(
  user: SessionUser,
): Promise<TariffSettingsView | null> {
  if (!canViewGlobalSettings(user.role)) return null;
  const [tariffs, changes] = await Promise.all([
    getGlobalTariffs(),
    settingsRepository.listRecentTariffChanges(RECENT_CHANGES),
  ]);
  return {
    tariffs,
    recentChanges: changes.map((change) => ({
      id: change.id,
      actorName: change.actor.name,
      createdAt: change.createdAt,
      detail: change.detail ?? "",
    })),
  };
}

/** Texto del historial con solo los valores que cambiaron. */
export function describeTariffChanges(
  before: GlobalTariffs,
  after: GlobalTariffs,
): string[] {
  const lines: string[] = [];
  if (before.minDiagnosisFeeCents !== after.minDiagnosisFeeCents) {
    lines.push(
      `Tarifa mínima de diagnóstico: de ${formatPEN(before.minDiagnosisFeeCents)} a ${formatPEN(after.minDiagnosisFeeCents)}.`,
    );
  }
  if (before.managementFeeCents !== after.managementFeeCents) {
    lines.push(
      `Monto de gestión: de ${formatPEN(before.managementFeeCents)} a ${formatPEN(after.managementFeeCents)}.`,
    );
  }
  if (before.serviceWarrantyDays !== after.serviceWarrantyDays) {
    lines.push(
      `Garantía de servicio: de ${before.serviceWarrantyDays} a ${after.serviceWarrantyDays} días.`,
    );
  }
  return lines;
}

/**
 * Guarda las tarifas globales y registra el cambio en el historial de
 * configuración. Si no cambió nada, no escribe.
 */
export async function updateTariffs(
  user: SessionUser,
  input: TariffsInput,
): Promise<ActionResult<{ changed: boolean }>> {
  const denied = checkGlobalSettingsMutation(user.role);
  if (denied) return fail(denied);

  const { updatedAt, ...current } = await readStoredTariffs();
  const changes = describeTariffChanges(current, input);
  if (changes.length === 0) return ok({ changed: false });

  const saved = await settingsRepository.updateTariffs({
    actorId: user.id,
    expectedUpdatedAt: updatedAt,
    minDiagnosisFee: centsToDecimalString(input.minDiagnosisFeeCents),
    managementFee: centsToDecimalString(input.managementFeeCents),
    serviceWarrantyDays: input.serviceWarrantyDays,
    detail: changes.join(" / "),
  });
  if (!saved) return fail(TARIFFS_CHANGED);
  return ok({ changed: true });
}
