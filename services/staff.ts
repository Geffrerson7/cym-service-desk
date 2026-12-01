// Cuentas del personal (HU-03). Solo el ADMIN_GENERAL modifica; DEMO solo lee.

import type { Role } from "@/generated/prisma/enums";
import { type ActionResult, fail, ok } from "@/lib/action-result";
import { auth } from "@/lib/auth";
import type {
  StaffCreateInput,
  StaffFilters,
  StaffRole,
} from "@/lib/schemas/staff";
import * as branchRepository from "@/repositories/branch-repository";
import * as staffRepository from "@/repositories/staff-repository";
import type { SessionUser } from "@/services/auth";
import {
  canViewGlobalSettings,
  checkGlobalSettingsMutation,
} from "@/services/authorization";
import { FINAL_STATUS_LIST } from "@/services/order-state-machine";

export const REASSIGN_ACTIVE_ORDERS = "Reasigna primero sus órdenes activas";
const NOT_FOUND = "La cuenta no existe.";
const EMAIL_TAKEN = "Ya existe una cuenta con este correo.";
const BRANCH_NOT_ACTIVE = "Elige una sucursal activa.";

function isStaffRole(role: Role): role is StaffRole {
  return role === "ADMIN_SUCURSAL" || role === "TECNICO";
}

export type StaffListItem = {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  isActive: boolean;
  branchName: string | null;
};

/** null si el usuario no puede ver al personal. */
export async function listStaff(
  user: SessionUser,
  filters: StaffFilters,
): Promise<StaffListItem[] | null> {
  if (!canViewGlobalSettings(user.role)) return null;
  const staff = await staffRepository.listStaff(filters);
  return staff.flatMap((member) =>
    isStaffRole(member.role)
      ? [
          {
            id: member.id,
            name: member.name,
            email: member.email,
            role: member.role,
            isActive: member.isActive,
            branchName: member.branch?.name ?? null,
          },
        ]
      : [],
  );
}

export type StaffDetail = StaffListItem & {
  branchId: string | null;
  /** Solo para técnicos: órdenes asignadas sin entregar ni cerrar. */
  activeOrders: string[];
};

export async function getStaffMember(
  user: SessionUser,
  id: string,
): Promise<StaffDetail | null> {
  if (!canViewGlobalSettings(user.role)) return null;
  const member = await staffRepository.findStaffMember(id);
  if (!member || !isStaffRole(member.role)) return null;
  const activeOrders =
    member.role === "TECNICO" ? await activeOrdersOf(member.id) : [];
  return {
    id: member.id,
    name: member.name,
    email: member.email,
    role: member.role,
    isActive: member.isActive,
    branchId: member.branchId,
    branchName: member.branch?.name ?? null,
    activeOrders,
  };
}

export async function createStaffAccount(
  user: SessionUser,
  input: StaffCreateInput,
): Promise<ActionResult<{ id: string }>> {
  const denied = checkGlobalSettingsMutation(user.role);
  if (denied) return fail(denied);

  const branch = await branchRepository.findBranchById(input.branchId);
  if (!branch?.isActive) {
    return fail(BRANCH_NOT_ACTIVE, { branchId: BRANCH_NOT_ACTIVE });
  }

  // El mismo algoritmo que Better Auth usa al iniciar sesión.
  const context = await auth.$context;
  const passwordHash = await context.password.hash(input.password);

  const created = await staffRepository.createStaffAccount({
    name: input.name,
    email: input.email,
    role: input.role,
    branchId: input.branchId,
    passwordHash,
  });
  if (!created) return fail(EMAIL_TAKEN, { email: EMAIL_TAKEN });
  return ok(created);
}

export async function changeStaffBranch(
  user: SessionUser,
  id: string,
  branchId: string,
): Promise<ActionResult<null>> {
  const denied = checkGlobalSettingsMutation(user.role);
  if (denied) return fail(denied);

  const member = await staffRepository.findStaffMember(id);
  if (!member || !isStaffRole(member.role)) return fail(NOT_FOUND);
  if (member.branchId === branchId) {
    return fail("La persona ya pertenece a esa sucursal.", {
      branchId: "Elige una sucursal distinta de la actual.",
    });
  }

  const branch = await branchRepository.findBranchById(branchId);
  if (!branch?.isActive) {
    return fail(BRANCH_NOT_ACTIVE, { branchId: BRANCH_NOT_ACTIVE });
  }

  const blocked = await blockIfTechnicianHasActiveOrders(member);
  if (blocked) return blocked;

  await staffRepository.updateStaffBranch(id, branchId);
  return ok(null);
}

export async function setStaffActive(
  user: SessionUser,
  id: string,
  isActive: boolean,
): Promise<ActionResult<null>> {
  const denied = checkGlobalSettingsMutation(user.role);
  if (denied) return fail(denied);

  const member = await staffRepository.findStaffMember(id);
  if (!member || !isStaffRole(member.role)) return fail(NOT_FOUND);

  if (!isActive) {
    const blocked = await blockIfTechnicianHasActiveOrders(member);
    if (blocked) return blocked;
  }

  await staffRepository.setStaffActive(id, isActive);
  return ok(null);
}

function activeOrdersOf(technicianId: string): Promise<string[]> {
  return staffRepository.findActiveOrderNumbersForTechnician(
    technicianId,
    FINAL_STATUS_LIST,
  );
}

/** Un técnico con órdenes activas no se cambia de sucursal ni se desactiva. */
async function blockIfTechnicianHasActiveOrders(member: {
  id: string;
  role: Role;
}): Promise<ActionResult<null> | null> {
  if (member.role !== "TECNICO") return null;
  const orders = await activeOrdersOf(member.id);
  if (orders.length === 0) return null;
  return fail(`${REASSIGN_ACTIVE_ORDERS}: ${orders.join(", ")}.`);
}
