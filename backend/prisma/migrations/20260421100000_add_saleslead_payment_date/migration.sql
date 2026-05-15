-- AlterTable
ALTER TABLE "SalesLead" ADD COLUMN "paymentDate" TIMESTAMP(3);

-- Index for date range filters
CREATE INDEX "SalesLead_companyId_paymentDate_idx" ON "SalesLead"("companyId", "paymentDate");
