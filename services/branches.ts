// Gestión de sucursales (HU-02). Solo el ADMIN_GENERAL modifica; DEMO solo lee.

import { type ActionResult, fail, ok } from "@/lib/action-result";
import type { BranchInput } from "@/lib/schemas/branch";
import * as branchRepository from "@/repositories/branch-repository";
import type { SessionUser } from "@/services/auth";
import {
  canViewGlobalSettings,
  checkGlobalSettingsMutation,
} from "@/services/authorization";

const NOT_FOUND = "La sucursal no existe.";
const PREFIX_LOCKED =
  "El prefijo no se puede cambiar porque la sucursal ya tiene órdenes.";

function prefixTaken(prefix: string) {
  return `Ya existe una sucursal con el prefijo ${prefix}.`;
}

export type BranchListItem = {
  id: string;
  name: string;
  prefix: string;
  address: string;
  isActive: boolean;
  staffCount: number;
};

/** null si el usuario no puede ver las sucursales. */
export async function listBranches(
  user: SessionUser,
): Promise<BranchListItem[] | null> {
  if (!canViewGlobalSettings(user.role)) return null;
  const branches = await branchRepository.listBranchesWithStaffCount();
  return branches.map(({ _count, ...branch }) => ({
    ...branch,
    staffCount: _count.staff,
  }));
}

export type BranchOption = { id: string; name: string; isActive: boolean };

/** Sucursales para selectores y filtros. null si el usuario no puede verlas. */
export async function listBranchOptions(
  user: SessionUser,
): Promise<BranchOption[] | null> {
  if (!canViewGlobalSettings(user.role)) return null;
  return branchRepository.listBranchOptions();
}

export type BranchDetail = {
  id: string;
  name: string;
  prefix: string;
  address: string;
  whatsapp: string;
  openingHours: string;
  isActive: boolean;
  /** El prefijo solo se puede cambiar si la sucursal no tiene órdenes. */
  canEditPrefix: boolean;
};

/** null si no existe o si el usuario no puede verla. */
export async function getBranch(
  user: SessionUser,
  id: string,
): Promise<BranchDetail | null> {
  if (!canViewGlobalSettings(user.role)) return null;
  const branch = await branchRepository.findBranchById(id);
  if (!branch) return null;
  const orders = await branchRepository.countBranchOrders(id);
  return { ...branch, canEditPrefix: orders === 0 };
}

export async function createBranch(
  user: SessionUser,
  input: BranchInput,
): Promise<ActionResult<{ id: string }>> {
  const denied = checkGlobalSettingsMutation(user.role);
  if (denied) return fail(denied);

  if (await branchRepository.findBranchIdByPrefix(input.prefix)) {
    return failPrefixTaken(input.prefix);
  }
  const created = await branchRepository.createBranch(input);
  if (!created) return failPrefixTaken(input.prefix);
  return ok(created);
}

export async function updateBranch(
  user: SessionUser,
  id: string,
  input: BranchInput,
): Promise<ActionResult<{ id: string }>> {
  const denied = checkGlobalSettingsMutation(user.role);
  if (denied) return fail(denied);

  const current = await branchRepository.findBranchById(id);
  if (!current) return fail(NOT_FOUND);

  if (input.prefix !== current.prefix) {
    // Cambiar el prefijo de una sucursal con órdenes podría liberar un prefijo
    // ya usado en números de orden y provocar números repetidos.
    if ((await branchRepository.countBranchOrders(id)) > 0) {
      return fail(PREFIX_LOCKED, { prefix: PREFIX_LOCKED });
    }
    const owner = await branchRepository.findBranchIdByPrefix(input.prefix);
    if (owner && owner.id !== id) return failPrefixTaken(input.prefix);
  }

  const updated = await branchRepository.updateBranch(id, input);
  if (!updated) return failPrefixTaken(input.prefix);
  return ok(updated);
}

export async function setBranchActive(
  user: SessionUser,
  id: string,
  isActive: boolean,
): Promise<ActionResult<null>> {
  const denied = checkGlobalSettingsMutation(user.role);
  if (denied) return fail(denied);

  if (!(await branchRepository.findBranchById(id))) return fail(NOT_FOUND);
  await branchRepository.setBranchActive(id, isActive);
  return ok(null);
}

function failPrefixTaken<T>(prefix: string): ActionResult<T> {
  const message = prefixTaken(prefix);
  return fail(message, { prefix: message });
}
