-- CreateEnum
CREATE TYPE "OrderDraftKind" AS ENUM ('NEW_ORDER', 'REENTRY');

-- CreateTable
CREATE TABLE "order_draft" (
    "id" TEXT NOT NULL,
    "kind" "OrderDraftKind" NOT NULL,
    "branchId" TEXT,
    "originalOrderId" TEXT,
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "customerName" TEXT,
    "documentNumber" VARCHAR(11),
    "equipment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_draft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "order_draft_branchId_updatedAt_idx" ON "order_draft"("branchId", "updatedAt");

-- CreateIndex
CREATE INDEX "order_draft_updatedAt_idx" ON "order_draft"("updatedAt");

-- AddForeignKey
ALTER TABLE "order_draft" ADD CONSTRAINT "order_draft_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_draft" ADD CONSTRAINT "order_draft_originalOrderId_fkey" FOREIGN KEY ("originalOrderId") REFERENCES "service_order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_draft" ADD CONSTRAINT "order_draft_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_draft" ADD CONSTRAINT "order_draft_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

