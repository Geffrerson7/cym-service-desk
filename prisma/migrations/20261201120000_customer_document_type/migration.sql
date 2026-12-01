-- Clientes con DNI (persona) o RUC (empresa, con razón social).
-- Se renombra la columna "dni" para conservar los clientes ya registrados:
-- todos quedan como documentType = 'DNI'.

-- CreateEnum
CREATE TYPE "CustomerDocumentType" AS ENUM ('DNI', 'RUC');

-- DropIndex
DROP INDEX "customer_dni_key";

-- AlterTable
ALTER TABLE "customer" RENAME COLUMN "dni" TO "documentNumber";
ALTER TABLE "customer" ALTER COLUMN "documentNumber" TYPE VARCHAR(11);
ALTER TABLE "customer" ADD COLUMN "documentType" "CustomerDocumentType" NOT NULL DEFAULT 'DNI';

-- CreateIndex
CREATE INDEX "customer_documentNumber_idx" ON "customer"("documentNumber");

-- CreateIndex
CREATE UNIQUE INDEX "customer_documentType_documentNumber_key" ON "customer"("documentType", "documentNumber");
