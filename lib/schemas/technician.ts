import { z } from "zod";

import { OrderStatus } from "@/generated/prisma/enums";
import { isPlainDate } from "@/lib/dates";

const plainDate = z.string().refine(isPlainDate).optional().catch(undefined);

/**
 * Filtros de las órdenes activas de un técnico (?estado=…&desde=…&hasta=…).
 * Valores inválidos se ignoran; si "desde" es posterior a "hasta", se invierten.
 */
export const technicianOrderFiltersSchema = z
  .object({
    status: z.enum(OrderStatus).optional().catch(undefined),
    from: plainDate,
    to: plainDate,
  })
  .transform((filters) =>
    filters.from && filters.to && filters.from > filters.to
      ? { ...filters, from: filters.to, to: filters.from }
      : filters,
  );

export type TechnicianOrderFilters = z.infer<
  typeof technicianOrderFiltersSchema
>;
