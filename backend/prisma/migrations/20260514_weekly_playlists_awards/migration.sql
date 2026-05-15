-- EDIT-033 + EDIT-034: Weekly Smart Playlists + Voice Awards
-- Har yakshanba 22:00 Toshkent generatsiya qilinadigan snapshot jadvallar.

-- ─── SmartPlaylist ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "SmartPlaylist" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "weekStart" DATE NOT NULL,
    "category" TEXT NOT NULL,
    "audioIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "rationale" TEXT,
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SmartPlaylist_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SmartPlaylist_companyId_weekStart_category_key"
    ON "SmartPlaylist"("companyId", "weekStart", "category");

CREATE INDEX IF NOT EXISTS "SmartPlaylist_companyId_weekStart_idx"
    ON "SmartPlaylist"("companyId", "weekStart");

ALTER TABLE "SmartPlaylist"
    ADD CONSTRAINT "SmartPlaylist_companyId_fkey"
    FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─── WeeklyAward ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "WeeklyAward" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "weekStart" DATE NOT NULL,
    "category" TEXT NOT NULL,
    "managerId" TEXT,
    "audioId" TEXT,
    "rationale" TEXT,
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WeeklyAward_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "WeeklyAward_companyId_weekStart_category_key"
    ON "WeeklyAward"("companyId", "weekStart", "category");

CREATE INDEX IF NOT EXISTS "WeeklyAward_companyId_weekStart_idx"
    ON "WeeklyAward"("companyId", "weekStart");

ALTER TABLE "WeeklyAward"
    ADD CONSTRAINT "WeeklyAward_companyId_fkey"
    FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "WeeklyAward"
    ADD CONSTRAINT "WeeklyAward_managerId_fkey"
    FOREIGN KEY ("managerId") REFERENCES "Manager"("id") ON DELETE SET NULL ON UPDATE CASCADE;
