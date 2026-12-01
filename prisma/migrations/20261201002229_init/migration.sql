-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN_GENERAL', 'ADMIN_SUCURSAL', 'TECNICO', 'DEMO');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('INGRESADO', 'EN_DIAGNOSTICO', 'ESPERANDO_APROBACION', 'EN_REPARACION', 'REINGRESO_GARANTIA_SERV', 'LISTO_PARA_ENTREGA', 'INGRESADO_GARANTIA', 'EVALUACION_GARANTIA', 'DERIVADO_A_SERVICIO', 'ENVIADO_A_STA', 'ESPERANDO_APROB_STA', 'LISTO_ENTREGA_GARANTIA', 'CERRADO_NOTA_CREDITO', 'ENTREGADO');

-- CreateEnum
CREATE TYPE "OrderType" AS ENUM ('SERVICE', 'WARRANTY');

-- CreateEnum
CREATE TYPE "Accessory" AS ENUM ('CHARGER', 'BATTERY', 'CABLE', 'MOUSE', 'CASE', 'COOLER', 'OTHER');

-- CreateEnum
CREATE TYPE "PhysicalCondition" AS ENUM ('GOOD', 'SCRATCHES', 'DENTS', 'CRACKS', 'MISSING_SCREWS');

-- CreateEnum
CREATE TYPE "WarrantyCause" AS ENUM ('MISUSE', 'SOFTWARE', 'FACTORY_DEFECT');

-- CreateEnum
CREATE TYPE "StaResolution" AS ENUM ('WARRANTY_APPROVED', 'USER_FAULT', 'EXTERNAL_QUOTE', 'CREDIT_NOTE');

-- CreateEnum
CREATE TYPE "CreditNoteType" AS ENUM ('PRODUCT_EXCHANGE', 'CREDIT_BALANCE');

-- CreateEnum
CREATE TYPE "QuoteResponse" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "QuoteItemType" AS ENUM ('SERVICE', 'PART');

-- CreateEnum
CREATE TYPE "SettlementItemType" AS ENUM ('SERVICE', 'PART', 'DISCARD');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'CARD', 'YAPE_PLIN', 'TRANSFER');

-- CreateEnum
CREATE TYPE "OrderEventType" AS ENUM ('CREATED', 'STATUS_CHANGED', 'NOTE_ADDED', 'TECHNICIAN_ASSIGNED', 'TRANSFERRED', 'WARRANTY_EVALUATED', 'STA_SENT', 'STA_RESOLVED', 'QUOTE_CREATED', 'QUOTE_APPROVED', 'QUOTE_REJECTED', 'SETTLEMENT_RECORDED', 'PAYMENT_RECORDED', 'DELIVERED');

-- CreateEnum
CREATE TYPE "SettingsChangeType" AS ENUM ('TARIFFS_UPDATED', 'LOGO_UPDATED', 'LOGO_RESTORED', 'ICON_UPDATED', 'ICON_RESTORED', 'BRAND_NAME_TOGGLED');

-- CreateTable
CREATE TABLE "user" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "role" "Role" NOT NULL,
    "branchId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session" (
    "id" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,

    CONSTRAINT "session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jwks" (
    "id" TEXT NOT NULL,
    "publicKey" TEXT NOT NULL,
    "privateKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "alg" TEXT,
    "crv" TEXT,

    CONSTRAINT "jwks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "branch" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "prefix" VARCHAR(3) NOT NULL,
    "address" TEXT NOT NULL,
    "whatsapp" TEXT NOT NULL,
    "openingHours" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "orderCounter" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "branch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "dni" VARCHAR(8) NOT NULL,
    "whatsapp" TEXT NOT NULL,
    "email" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment_type" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "equipment_type_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_order" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "trackingToken" TEXT NOT NULL,
    "type" "OrderType" NOT NULL,
    "status" "OrderStatus" NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "branchId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "technicianId" TEXT,
    "createdById" TEXT NOT NULL,
    "equipmentTypeId" TEXT NOT NULL,
    "brand" TEXT,
    "model" TEXT,
    "serialNumber" TEXT,
    "reportedFault" TEXT NOT NULL,
    "accessories" "Accessory"[],
    "accessoriesOther" TEXT,
    "physicalConditions" "PhysicalCondition"[],
    "physicalNotes" TEXT,
    "originalOrderId" TEXT,
    "isPriority" BOOLEAN NOT NULL DEFAULT false,
    "purchaseReceipt" TEXT,
    "purchaseDate" DATE,
    "warrantyMonths" INTEGER,
    "warrantyException" BOOLEAN NOT NULL DEFAULT false,
    "warrantyCause" "WarrantyCause",
    "staName" TEXT,
    "staSentAt" DATE,
    "staResolution" "StaResolution",
    "staReturnedAt" DATE,
    "staQuoteAmount" DECIMAL(10,2),
    "staQuoteResponse" "QuoteResponse",
    "staQuoteRespondedAt" TIMESTAMP(3),
    "creditNoteType" "CreditNoteType",
    "creditNoteProduct" TEXT,
    "creditNoteAmount" DECIMAL(10,2),
    "deliveredAt" TIMESTAMP(3),
    "paidAmount" DECIMAL(10,2),
    "paymentMethod" "PaymentMethod",
    "paidAt" TIMESTAMP(3),
    "paidBranchId" TEXT,
    "paymentTakenById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_photo" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_photo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_event" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "type" "OrderEventType" NOT NULL,
    "actorId" TEXT,
    "fromStatus" "OrderStatus",
    "toStatus" "OrderStatus",
    "detail" TEXT,
    "fromBranchId" TEXT,
    "toBranchId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "partsOnly" BOOLEAN NOT NULL DEFAULT false,
    "response" "QuoteResponse" NOT NULL DEFAULT 'PENDING',
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote_item" (
    "id" TEXT NOT NULL,
    "quoteId" TEXT NOT NULL,
    "type" "QuoteItemType" NOT NULL,
    "description" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "quote_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote_option" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "description" TEXT,
    "price" DECIMAL(10,2) NOT NULL,
    "isRecommended" BOOLEAN NOT NULL DEFAULT false,
    "isSelected" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "quote_option_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settlement_item" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "type" "SettlementItemType" NOT NULL,
    "description" TEXT NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "quoteOptionId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "settlement_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "minDiagnosisFee" DECIMAL(10,2) NOT NULL,
    "managementFee" DECIMAL(10,2) NOT NULL,
    "serviceWarrantyDays" INTEGER NOT NULL DEFAULT 60,
    "logoPublicId" TEXT,
    "iconPublicId" TEXT,
    "showBrandName" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings_change" (
    "id" TEXT NOT NULL,
    "type" "SettingsChangeType" NOT NULL,
    "actorId" TEXT NOT NULL,
    "detail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "settings_change_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_limit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rate_limit_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

-- CreateIndex
CREATE INDEX "user_branchId_role_isActive_idx" ON "user"("branchId", "role", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "session_token_key" ON "session"("token");

-- CreateIndex
CREATE INDEX "session_userId_idx" ON "session"("userId");

-- CreateIndex
CREATE INDEX "account_userId_idx" ON "account"("userId");

-- CreateIndex
CREATE INDEX "verification_identifier_idx" ON "verification"("identifier");

-- CreateIndex
CREATE UNIQUE INDEX "branch_prefix_key" ON "branch"("prefix");

-- CreateIndex
CREATE UNIQUE INDEX "customer_dni_key" ON "customer"("dni");

-- CreateIndex
CREATE INDEX "customer_name_idx" ON "customer"("name");

-- CreateIndex
CREATE INDEX "customer_whatsapp_idx" ON "customer"("whatsapp");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_type_name_key" ON "equipment_type"("name");

-- CreateIndex
CREATE UNIQUE INDEX "service_order_number_key" ON "service_order"("number");

-- CreateIndex
CREATE UNIQUE INDEX "service_order_trackingToken_key" ON "service_order"("trackingToken");

-- CreateIndex
CREATE INDEX "service_order_branchId_status_idx" ON "service_order"("branchId", "status");

-- CreateIndex
CREATE INDEX "service_order_technicianId_status_idx" ON "service_order"("technicianId", "status");

-- CreateIndex
CREATE INDEX "service_order_customerId_idx" ON "service_order"("customerId");

-- CreateIndex
CREATE INDEX "service_order_receivedAt_idx" ON "service_order"("receivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "order_photo_publicId_key" ON "order_photo"("publicId");

-- CreateIndex
CREATE INDEX "order_photo_orderId_idx" ON "order_photo"("orderId");

-- CreateIndex
CREATE INDEX "order_event_orderId_createdAt_idx" ON "order_event"("orderId", "createdAt");

-- CreateIndex
CREATE INDEX "quote_orderId_idx" ON "quote"("orderId");

-- CreateIndex
CREATE INDEX "quote_item_quoteId_idx" ON "quote_item"("quoteId");

-- CreateIndex
CREATE INDEX "quote_option_itemId_idx" ON "quote_option"("itemId");

-- CreateIndex
CREATE INDEX "settlement_item_orderId_idx" ON "settlement_item"("orderId");

-- CreateIndex
CREATE INDEX "settings_change_createdAt_idx" ON "settings_change"("createdAt");

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account" ADD CONSTRAINT "account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_order" ADD CONSTRAINT "service_order_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_order" ADD CONSTRAINT "service_order_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_order" ADD CONSTRAINT "service_order_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_order" ADD CONSTRAINT "service_order_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_order" ADD CONSTRAINT "service_order_equipmentTypeId_fkey" FOREIGN KEY ("equipmentTypeId") REFERENCES "equipment_type"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_order" ADD CONSTRAINT "service_order_originalOrderId_fkey" FOREIGN KEY ("originalOrderId") REFERENCES "service_order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_order" ADD CONSTRAINT "service_order_paidBranchId_fkey" FOREIGN KEY ("paidBranchId") REFERENCES "branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_order" ADD CONSTRAINT "service_order_paymentTakenById_fkey" FOREIGN KEY ("paymentTakenById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_photo" ADD CONSTRAINT "order_photo_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "service_order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_event" ADD CONSTRAINT "order_event_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "service_order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_event" ADD CONSTRAINT "order_event_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_event" ADD CONSTRAINT "order_event_fromBranchId_fkey" FOREIGN KEY ("fromBranchId") REFERENCES "branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_event" ADD CONSTRAINT "order_event_toBranchId_fkey" FOREIGN KEY ("toBranchId") REFERENCES "branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote" ADD CONSTRAINT "quote_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "service_order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote" ADD CONSTRAINT "quote_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote_item" ADD CONSTRAINT "quote_item_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "quote"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote_option" ADD CONSTRAINT "quote_option_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "quote_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_item" ADD CONSTRAINT "settlement_item_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "service_order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_item" ADD CONSTRAINT "settlement_item_quoteOptionId_fkey" FOREIGN KEY ("quoteOptionId") REFERENCES "quote_option"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_item" ADD CONSTRAINT "settlement_item_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settings_change" ADD CONSTRAINT "settings_change_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
