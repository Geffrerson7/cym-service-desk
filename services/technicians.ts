// Técnicos y su carga de trabajo (HU-11, punto 5 de docs/prompt-1.md):
// cuántas órdenes activas (asignadas y no entregadas ni cerradas) tiene cada uno.

import type { OrderStatus } from "@/generated/prisma/enums";
import { PAGE_SIZE, type Paginated, paginate } from "@/lib/pagination";
import * as staffRepository from "@/repositories/staff-repository";
import type { SessionUser } from "@/services/auth";
import { technicianScopeFor } from "@/services/authorization";
import { FINAL_STATUS_LIST } from "@/services/order-state-machine";

export type TechnicianWorkloadItem = {
  id: string;
  name: string;
  branchName: string | null;
  activeOrders: number;
};

/**
 * Una página de técnicos activos con su carga. El ADMIN_SUCURSAL ve siempre su
 * sucursal (se ignora el filtro); el ADMIN_GENERAL y DEMO, la del filtro o todas.
 * null si el usuario no puede ver la pantalla.
 */
export async function listTechnicianWorkload(
  user: SessionUser,
  filters: { branchId?: string },
  page: number,
): Promise<Paginated<TechnicianWorkloadItem> | null> {
  const scope = technicianScopeFor(user);
  if (!scope) return null;
  const branchId = scope.branchId ?? filters.branchId;

  const pagination = paginate({
    total: await staffRepository.countActiveTechnicians(branchId),
    page,
    pageSize: PAGE_SIZE,
  });
  const technicians = await staffRepository.listTechnicianWorkload(
    branchId,
    FINAL_STATUS_LIST,
    { skip: pagination.skip, take: pagination.pageSize },
  );
  return {
    pagination,
    items: technicians.map((technician) => ({
      id: technician.id,
      name: technician.name,
      branchName: technician.branch?.name ?? null,
      activeOrders: technician.activeOrders,
    })),
  };
}

export type TechnicianDetail = {
  id: string;
  name: string;
  branchName: string | null;
  isActive: boolean;
  orders: {
    id: string;
    number: string;
    status: OrderStatus;
    receivedAt: Date;
    isPriority: boolean;
    equipment: string;
  }[];
};

export type TechnicianDetailResult =
  | { status: "ok"; technician: TechnicianDetail }
  | { status: "not_found" }
  | { status: "forbidden" };

/** Un técnico con sus órdenes activas (HU-11, criterio 2). */
export async function getTechnicianWorkload(
  user: SessionUser,
  id: string,
): Promise<TechnicianDetailResult> {
  const scope = technicianScopeFor(user);
  if (!scope) return { status: "forbidden" };

  const technician = await staffRepository.findTechnicianWithActiveOrders(
    id,
    FINAL_STATUS_LIST,
  );
  if (!technician || technician.role !== "TECNICO") {
    return { status: "not_found" };
  }
  if (scope.branchId && scope.branchId !== technician.branchId) {
    return { status: "forbidden" };
  }

  return {
    status: "ok",
    technician: {
      id: technician.id,
      name: technician.name,
      branchName: technician.branch?.name ?? null,
      isActive: technician.isActive,
      orders: technician.assignedOrders.map((order) => ({
        id: order.id,
        number: order.number,
        status: order.status,
        receivedAt: order.receivedAt,
        isPriority: order.isPriority,
        equipment: [order.equipmentType.name, order.brand, order.model]
          .filter(Boolean)
          .join(" · "),
      })),
    },
  };
}
