// Gestión de sucursales (HU-02). Solo el ADMIN_GENERAL modifica; DEMO solo lee.

import { type ActionResult, fail, ok } from "@/lib/action-result";
import { PAGE_SIZE, type Paginated, paginate } from "@/lib/pagination";
import { type DaySchedule, parseStoredSchedule } from "@/lib/schedule";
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
  whatsapp: string;
  openingSchedule: DaySchedule[];
  isActive: boolean;
  staffCount: number;
  /** El prefijo solo se puede cambiar si la sucursal nunca emitió órdenes. */
  canEditPrefix: boolean;
};

/** Una página de sucursales, opcionalmente filtradas por nombre. null si el usuario no puede verlas. */
export async function listBranches(
  user: SessionUser,
  page: number,
  query?: string,
): Promise<Paginated<BranchListItem> | null> {
  if (!canViewGlobalSettings(user.role)) return null;
  const pagination = paginate({
    total: await branchRepository.countBranches(query),
    page,
    pageSize: PAGE_SIZE,
  });
  const branches = await branchRepository.listBranchesWithStaffCount({
    skip: pagination.skip,
    take: pagination.pageSize,
    query,
  });
  return {
    pagination,
    items: branches.map(
      ({ _count, orderCounter, openingSchedule, ...branch }) => ({
        ...branch,
        openingSchedule: parseStoredSchedule(openingSchedule),
        staffCount: _count.staff,
        canEditPrefix: orderCounter === 0,
      }),
    ),
  };
}

export type BranchOption = { id: string; name: string; isActive: boolean };

/** Sucursales para selectores y filtros. null si el usuario no puede verlas. */
export async function listBranchOptions(
  user: SessionUser,
): Promise<BranchOption[] | null> {
  if (!canViewGlobalSettings(user.role)) return null;
  return branchRepository.listBranchOptions();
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
