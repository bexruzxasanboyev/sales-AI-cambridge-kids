-- Scenario restructure: variant + nodes/edges → category (4 types) + sections (JSON)

-- 1. Drop old unique constraint
ALTER TABLE "Scenario" DROP CONSTRAINT IF EXISTS "Scenario_companyId_category_variant_key";

-- 2. Add new sections column (nullable first for existing rows)
ALTER TABLE "Scenario" ADD COLUMN "sections" JSONB;

-- 3. Backfill existing rows with empty array
UPDATE "Scenario" SET "sections" = '[]'::jsonb WHERE "sections" IS NULL;

-- 4. Make NOT NULL
ALTER TABLE "Scenario" ALTER COLUMN "sections" SET NOT NULL;

-- 5. Drop old columns (variant, nodes, edges)
ALTER TABLE "Scenario" DROP COLUMN IF EXISTS "variant";
ALTER TABLE "Scenario" DROP COLUMN IF EXISTS "nodes";
ALTER TABLE "Scenario" DROP COLUMN IF EXISTS "edges";

-- 6. Dedup any (companyId, category) duplicates — keep the most recently updated row
DELETE FROM "Scenario" a
USING "Scenario" b
WHERE a."companyId" = b."companyId"
  AND a.category = b.category
  AND a."updatedAt" < b."updatedAt";

-- 7. Add new unique constraint (companyId, category)
CREATE UNIQUE INDEX "Scenario_companyId_category_key" ON "Scenario"("companyId", "category");
