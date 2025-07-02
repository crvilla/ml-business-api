-- AlterEnum
ALTER TYPE "SalesChatStatus" ADD VALUE 'PAUSED_BY_INACTIVITY';

-- AlterTable
ALTER TABLE "SalesChat" ADD COLUMN     "lastStatus" "SalesChatStatus";
