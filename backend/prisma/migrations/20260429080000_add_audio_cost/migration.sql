-- AudioCost: STT/Flash/Pro xarajatlarini har audio uchun yozadi.

CREATE TABLE "AudioCost" (
    "id" TEXT NOT NULL,
    "audioFileId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "sttProvider" TEXT,
    "sttMode" TEXT,
    "sttDurationSec" INTEGER,
    "sttCostUsd" DOUBLE PRECISION,
    "flashMode" TEXT,
    "flashInputTokens" INTEGER,
    "flashOutputTokens" INTEGER,
    "flashAudioSec" INTEGER,
    "flashCostUsd" DOUBLE PRECISION,
    "proMode" TEXT,
    "proInputTokens" INTEGER,
    "proOutputTokens" INTEGER,
    "proCostUsd" DOUBLE PRECISION,
    "totalCostUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AudioCost_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AudioCost_audioFileId_idx" ON "AudioCost"("audioFileId");
CREATE INDEX "AudioCost_companyId_createdAt_idx" ON "AudioCost"("companyId", "createdAt");

ALTER TABLE "AudioCost" ADD CONSTRAINT "AudioCost_audioFileId_fkey" FOREIGN KEY ("audioFileId") REFERENCES "AudioFile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AudioCost" ADD CONSTRAINT "AudioCost_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
