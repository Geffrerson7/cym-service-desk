-- AlterTable
ALTER TABLE "branch" DROP COLUMN "openingHours",
ADD COLUMN     "openingSchedule" JSONB NOT NULL DEFAULT '[]';

