-- Company: kompaniya testi savollari banki
ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "companyTestPool" JSONB;
ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "companyTestPoolUpdatedAt" TIMESTAMP(3);

-- CompanyTestAttempt — har urinish alohida row
CREATE TABLE IF NOT EXISTS "CompanyTestAttempt" (
    "id" TEXT NOT NULL,
    "managerId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "questions" JSONB NOT NULL,
    "orderIdxs" JSONB NOT NULL,
    "optionsOrder" JSONB NOT NULL,
    "answers" JSONB,
    "score" INTEGER,
    "passed" BOOLEAN NOT NULL DEFAULT false,
    "perQuestion" JSONB,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "CompanyTestAttempt_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CompanyTestAttempt_managerId_completedAt_idx"
    ON "CompanyTestAttempt"("managerId", "completedAt");
CREATE INDEX IF NOT EXISTS "CompanyTestAttempt_companyId_completedAt_idx"
    ON "CompanyTestAttempt"("companyId", "completedAt");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CompanyTestAttempt_managerId_fkey') THEN
    ALTER TABLE "CompanyTestAttempt"
      ADD CONSTRAINT "CompanyTestAttempt_managerId_fkey"
      FOREIGN KEY ("managerId") REFERENCES "Manager"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END$$;
