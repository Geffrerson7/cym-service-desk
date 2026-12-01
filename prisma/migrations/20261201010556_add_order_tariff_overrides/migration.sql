-- AlterEnum
ALTER TYPE "OrderEventType" ADD VALUE 'TARIFF_ADJUSTED';

-- AlterTable
ALTER TABLE "service_order" ADD COLUMN     "diagnosisFeeOverride" DECIMAL(10,2),
ADD COLUMN     "managementFeeOverride" DECIMAL(10,2);
