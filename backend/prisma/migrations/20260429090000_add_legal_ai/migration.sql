-- LegalAI: Yuridik AI agent (Smart-Advokat) — keys, messages, attachments, evidence, knowledge base.

CREATE TABLE "LegalCase" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "clientName" TEXT,
    "clientPhone" TEXT,
    "leadId" TEXT,
    "authority" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LegalCase_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LegalCase_companyId_idx" ON "LegalCase"("companyId");

ALTER TABLE "LegalCase" ADD CONSTRAINT "LegalCase_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

CREATE TABLE "LegalMessage" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "toolName" TEXT,
    "toolArgs" JSONB,
    "toolResult" JSONB,
    "tokensIn" INTEGER,
    "tokensOut" INTEGER,
    "model" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LegalMessage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LegalMessage_caseId_createdAt_idx" ON "LegalMessage"("caseId", "createdAt");

ALTER TABLE "LegalMessage" ADD CONSTRAINT "LegalMessage_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "LegalCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "LegalAttachment" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "extractedText" TEXT,
    "kind" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LegalAttachment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LegalAttachment_caseId_idx" ON "LegalAttachment"("caseId");

ALTER TABLE "LegalAttachment" ADD CONSTRAINT "LegalAttachment_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "LegalCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "LegalEvidence" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "rawData" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LegalEvidence_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LegalEvidence_caseId_idx" ON "LegalEvidence"("caseId");

ALTER TABLE "LegalEvidence" ADD CONSTRAINT "LegalEvidence_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "LegalCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "LegalKnowledge" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "fileUrl" TEXT,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LegalKnowledge_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LegalKnowledge_companyId_category_idx" ON "LegalKnowledge"("companyId", "category");

ALTER TABLE "LegalKnowledge" ADD CONSTRAINT "LegalKnowledge_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
