// Seed de la demo (skill demo-mode): crea la cuenta DEMO y datos ficticios.
// Solo corre con DEMO_MODE=true y en una base que tenga únicamente datos demo
// (su propia rama de Neon): nunca mezcla datos reales con los ficticios.
// Es idempotente: si los datos demo ya existen, no los duplica y solo
// sincroniza la contraseña de la cuenta DEMO con DEMO_USER_PASSWORD.
// Ejecutar con: pnpm seed:demo
import "dotenv/config";

import { randomUUID } from "node:crypto";

import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";

import { PrismaClient } from "../generated/prisma/client";
import { generateTrackingToken } from "../lib/order-number";
import { newOrderDraftSchema } from "../lib/schemas/order-draft";
import { buildDemoPlan, decimal, type DemoPlan } from "./demo-data";
import { createCredentialUser, upsertEquipmentTypes } from "./seed-base";

const envSchema = z.object({
  DEMO_MODE: z.literal("true", {
    error:
      "DEMO_MODE debe ser true: este seed solo corre en el despliegue de demostración.",
  }),
  DATABASE_URL_UNPOOLED: z.string().min(1, {
    error: "Falta DATABASE_URL_UNPOOLED.",
  }),
  DEMO_USER_EMAIL: z.email({
    error: "DEMO_USER_EMAIL no es un correo válido.",
  }),
  DEMO_USER_PASSWORD: z.string().min(8, {
    error: "DEMO_USER_PASSWORD debe tener al menos 8 caracteres.",
  }),
});

type Prisma = PrismaClient;

async function main(): Promise<void> {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const messages = parsed.error.issues.map((issue) => `- ${issue.message}`);
    throw new Error(`Variables de entorno inválidas:\n${messages.join("\n")}`);
  }
  const env = parsed.data;
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: env.DATABASE_URL_UNPOOLED }),
  });

  try {
    const plan = buildDemoPlan(new Date());
    const alreadySeeded = await assertDemoOnlyDatabase(prisma, plan);
    const equipmentTypes = await upsertEquipmentTypes(prisma);

    if (alreadySeeded) {
      console.log("Los datos demo ya existen; no se duplican.");
    } else {
      await createDemoData(prisma, plan, equipmentTypes);
      console.log(
        `Datos demo creados: ${plan.branches.length} sucursales, ${plan.staff.length} cuentas del personal, ${plan.customers.length} clientes y ${plan.orders.length} órdenes.`,
      );
    }

    await ensureDemoAccount(
      prisma,
      env.DEMO_USER_EMAIL,
      env.DEMO_USER_PASSWORD,
    );
    console.log("Seed demo completado.");
  } finally {
    await prisma.$disconnect();
  }
}

/**
 * La base debe estar vacía o tener solo los datos de este seed. Devuelve true
 * si los datos demo ya están. Lanza un error si hay datos que no son demo.
 */
async function assertDemoOnlyDatabase(
  prisma: Prisma,
  plan: DemoPlan,
): Promise<boolean> {
  const demoPrefixes = plan.branches.map((branch) => branch.prefix);
  const [foreignBranches, demoBranches, customers] = await Promise.all([
    prisma.branch.count({ where: { prefix: { notIn: demoPrefixes } } }),
    prisma.branch.count({ where: { prefix: { in: demoPrefixes } } }),
    prisma.customer.count(),
  ]);
  if (foreignBranches > 0 || (demoBranches === 0 && customers > 0)) {
    throw new Error(
      "La base tiene datos que no son de la demo. Usa una base (rama de Neon) solo para la demostración.",
    );
  }
  if (demoBranches > 0 && demoBranches < demoPrefixes.length) {
    throw new Error(
      "Los datos demo están incompletos. Reinicia la base de la demo y vuelve a ejecutar el seed.",
    );
  }
  return demoBranches === demoPrefixes.length;
}

/** Guarda todo el plan en una sola transacción: o se crea completo o nada. */
async function createDemoData(
  prisma: Prisma,
  plan: DemoPlan,
  equipmentTypes: Awaited<ReturnType<typeof upsertEquipmentTypes>>,
): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      await tx.settings.upsert({
        where: { id: 1 },
        create: {
          id: 1,
          minDiagnosisFee: decimal(plan.tariffs.minDiagnosisFeeCents),
          managementFee: decimal(plan.tariffs.managementFeeCents),
          serviceWarrantyDays: plan.tariffs.serviceWarrantyDays,
        },
        update: {
          minDiagnosisFee: decimal(plan.tariffs.minDiagnosisFeeCents),
          managementFee: decimal(plan.tariffs.managementFeeCents),
          serviceWarrantyDays: plan.tariffs.serviceWarrantyDays,
        },
      });

      const branchIds = new Map<string, string>();
      for (const branch of plan.branches) {
        const created = await tx.branch.create({
          data: {
            name: branch.name,
            prefix: branch.prefix,
            address: branch.address,
            whatsapp: branch.whatsapp,
            openingSchedule: branch.openingSchedule,
            orderCounter: branch.orderCounter,
          },
          select: { id: true },
        });
        branchIds.set(branch.key, created.id);
      }
      const branchId = (key: string) => {
        const id = branchIds.get(key);
        if (!id) throw new Error(`Sucursal demo inexistente: ${key}`);
        return id;
      };

      // El personal demo no inicia sesión (sin contraseña): solo figura en
      // las órdenes y en Configuración > Personal.
      const staffIds = new Map<string, string>();
      for (const member of plan.staff) {
        const id = randomUUID();
        await tx.user.create({
          data: {
            id,
            name: member.name,
            email: member.email,
            emailVerified: true,
            role: member.role,
            branchId: member.branchKey ? branchId(member.branchKey) : null,
            isActive: member.isActive,
          },
        });
        staffIds.set(member.key, id);
      }
      const staffId = (key: string) => {
        const id = staffIds.get(key);
        if (!id) throw new Error(`Personal demo inexistente: ${key}`);
        return id;
      };

      await tx.settingsChange.create({
        data: {
          type: "TARIFFS_UPDATED",
          actorId: staffId(plan.tariffsChange.actorKey),
          detail: plan.tariffsChange.detail,
          createdAt: plan.tariffsChange.createdAt,
        },
      });

      // Borradores de orden nueva: los valores pasan por el mismo esquema que
      // usa la aplicación al guardarlos.
      for (const draft of plan.formDrafts) {
        const values = newOrderDraftSchema.parse({
          ...draft.values,
          equipmentTypeId: draft.equipmentType
            ? equipmentTypes[draft.equipmentType]
            : "",
        });
        await tx.orderDraft.create({
          data: {
            kind: "NEW_ORDER",
            branchId: branchId(draft.branchKey),
            createdById: staffId(draft.createdByKey),
            updatedById: staffId(draft.createdByKey),
            data: values,
            customerName: draft.customerName,
            documentNumber: draft.documentNumber,
            equipment: draft.equipment,
            createdAt: draft.updatedAt,
            updatedAt: draft.updatedAt,
          },
        });
      }

      const customerIds = new Map<string, string>();
      for (const customer of plan.customers) {
        const created = await tx.customer.create({
          data: {
            documentType: customer.documentType,
            documentNumber: customer.documentNumber,
            name: customer.name,
            whatsapp: customer.whatsapp,
            email: customer.email,
          },
          select: { id: true },
        });
        customerIds.set(customer.key, created.id);
      }

      // En orden de ingreso: la orden original existe antes que su reingreso.
      const orderIds = new Map<string, string>();
      for (const order of plan.orders) {
        const customerId = customerIds.get(order.customerKey);
        if (!customerId) {
          throw new Error(`Cliente demo inexistente: ${order.customerKey}`);
        }
        const originalOrderId = order.originalOrderKey
          ? orderIds.get(order.originalOrderKey)
          : undefined;
        const created = await tx.serviceOrder.create({
          data: {
            number: order.number,
            trackingToken: generateTrackingToken(),
            type: order.type,
            status: order.status,
            receivedAt: order.receivedAt,
            createdAt: order.receivedAt,
            branchId: branchId(order.branchKey),
            customerId,
            technicianId: order.technicianKey
              ? staffId(order.technicianKey)
              : null,
            createdById: staffId(order.createdByKey),
            equipmentTypeId: equipmentTypes[order.equipmentType],
            brand: order.brand,
            model: order.model,
            serialNumber: order.serialNumber,
            reportedFault: order.reportedFault,
            accessories: order.accessories,
            accessoriesOther: order.accessoriesOther,
            physicalConditions: order.physicalConditions,
            physicalNotes: order.physicalNotes,
            originalOrderId: originalOrderId ?? null,
            isPriority: order.isPriority,
            purchaseReceipt: order.purchaseReceipt,
            purchaseDate: order.purchaseDate,
            warrantyMonths: order.warrantyMonths,
            warrantyCause: order.warrantyCause,
            warrantyCauseReason: order.warrantyCauseReason,
            staName: order.staName,
            staSentAt: order.staSentAt,
            staResolution: order.staResolution,
            staReturnedAt: order.staReturnedAt,
            staQuoteAmount:
              order.staQuoteCents !== null
                ? decimal(order.staQuoteCents)
                : null,
            staQuoteResponse: order.staQuoteResponse,
            staQuoteRespondedAt: order.staQuoteRespondedAt,
            creditNoteType: order.creditNoteType,
            creditNoteProduct: order.creditNoteProduct,
            diagnosisFeeOverride:
              order.diagnosisFeeOverrideCents !== null
                ? decimal(order.diagnosisFeeOverrideCents)
                : null,
            managementFeeOverride:
              order.managementFeeOverrideCents !== null
                ? decimal(order.managementFeeOverrideCents)
                : null,
            deliveredAt: order.delivery?.deliveredAt ?? null,
            paidAmount: order.delivery
              ? decimal(order.delivery.paidCents)
              : null,
            paymentMethod: order.delivery?.method ?? null,
            paidAt: order.delivery?.deliveredAt ?? null,
            paidBranchId: order.delivery
              ? branchId(order.delivery.paidBranchKey)
              : null,
            paymentTakenById: order.delivery
              ? staffId(order.delivery.takenByKey)
              : null,
            events: {
              create: order.events.map((event) => ({
                type: event.type,
                actorId: event.actorKey ? staffId(event.actorKey) : null,
                fromStatus: event.fromStatus,
                toStatus: event.toStatus,
                detail: event.detail,
                fromBranchId: event.fromBranchKey
                  ? branchId(event.fromBranchKey)
                  : null,
                toBranchId: event.toBranchKey
                  ? branchId(event.toBranchKey)
                  : null,
                createdAt: event.createdAt,
              })),
            },
            quotes: order.quote
              ? {
                  create: [
                    {
                      createdById: staffId(order.quote.createdByKey),
                      partsOnly: order.quote.partsOnly,
                      response: order.quote.response,
                      respondedAt: order.quote.respondedAt,
                      createdAt: order.quote.createdAt,
                      items: {
                        create: order.quote.items.map((item, itemIndex) => ({
                          type: item.type,
                          description: item.description,
                          sortOrder: itemIndex,
                          options: {
                            create: item.options.map((option, index) => ({
                              description: option.description,
                              price: decimal(option.priceCents),
                              isRecommended: option.isRecommended,
                              isSelected: option.isSelected,
                              sortOrder: index,
                            })),
                          },
                        })),
                      },
                    },
                  ],
                }
              : undefined,
            settlementItems: {
              create: order.settlementItems.map((item) => ({
                type: item.type,
                description: item.description,
                price: decimal(item.priceCents),
                createdById: staffId(item.createdByKey),
                createdAt: item.createdAt,
              })),
            },
          },
          select: { id: true },
        });
        orderIds.set(order.key, created.id);
      }
    },
    { timeout: 120_000, maxWait: 20_000 },
  );
}

/**
 * Cuenta DEMO (solo lectura) con DEMO_USER_EMAIL y DEMO_USER_PASSWORD. Si ya
 * existe, se mantiene activa y su contraseña se sincroniza con la variable.
 */
async function ensureDemoAccount(
  prisma: Prisma,
  rawEmail: string,
  password: string,
): Promise<void> {
  const email = rawEmail.toLowerCase();
  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true, role: true },
  });
  if (!existing) {
    await createCredentialUser(prisma, {
      name: "Visitante demo",
      email,
      password,
      role: "DEMO",
    });
    console.log(`Cuenta demo creada: ${email}`);
    return;
  }
  if (existing.role !== "DEMO") {
    throw new Error(
      `${email} ya existe con otro rol; usa otro correo en DEMO_USER_EMAIL.`,
    );
  }
  const passwordHash = await hashPassword(password);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: existing.id },
      data: { isActive: true },
    }),
    prisma.account.updateMany({
      where: { userId: existing.id, providerId: "credential" },
      data: { password: passwordHash },
    }),
  ]);
  console.log(`Cuenta demo actualizada: ${email}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
