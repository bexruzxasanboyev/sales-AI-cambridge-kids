-- LegalCase: avtomatik tahlil natijasini saqlash uchun yangi maydonlar
ALTER TABLE "LegalCase"
  ADD COLUMN IF NOT EXISTS "letterDraft" TEXT,
  ADD COLUMN IF NOT EXISTS "letterPdfUrl" TEXT;
