/**
 * EDIT-015 + EDIT-018 — 7 etap (Sapronova) + 1 ostona standart audit struktura.
 *
 * Bu skript har kompaniya uchun `CriteriaCategory` darajasida 7+1 standart etapni
 * yaratadi (yoki yangilaydi). Asosiy logika `src/services/default-audit-stages.ts`'da —
 * shu modul endpoint controller'da ham ishlatiladi.
 *
 * Mavjud `seed-criteria-weights.ts` bilan TO'LIQ MOSLIK:
 *   - `seed-criteria-weights.ts` Criteria darajasidagi vaznlarni to'g'rilaydi
 *     (mavjud Criteria.name ga qarab Sapronova jadvalidan).
 *   - bu skript esa yetishmaydigan CriteriaCategory'larni boshlang'ich qilib
 *     yaratadi va `sortOrder` + `weight` field'larini default jadvalga moslab
 *     qo'yadi.
 *
 * Standart 7+1 etap (Sapronova):
 *   1. Salomlashish                       15%   sortOrder=1
 *   2. Tanishuv etaplari                  7%    sortOrder=2   (range 5-10%)
 *   3. Mijozni aniqlash                   10%   sortOrder=3
 *   4. Ehtiyoj aniqlash + Aktiv tinglash  15%   sortOrder=4
 *   5. Kursni taqdimot                    15%   sortOrder=5
 *   6. E'tirozlar bilan ishlash           60%   sortOrder=6   (kritik)
 *   7. Kelishuv + Bosim                   100%  sortOrder=7   (kritik)
 *   8. Ostona (Yakuniy follow-up)         5%    sortOrder=8   (finalizatsiya)
 *
 * Ishlatish:
 *   cd backend
 *   npx ts-node seed-default-audit-stages.ts                  # barcha kompaniyalar
 *   COMPANY_ID=cmnip... npx ts-node seed-default-audit-stages.ts
 *   npx ts-node seed-default-audit-stages.ts --force          # mavjud weight + sortOrder qayta yoziladi
 *
 * Idempotent — qayta ishga tushirsa:
 *   - Yo'q CriteriaCategory'larni yaratadi.
 *   - Mavjudlarning `weight` null bo'lsa to'ldiradi (`--force` bilan har doim).
 *   - Mavjudlarning `sortOrder` null/0 bo'lsa to'g'rilaydi (`--force` bilan har doim).
 */
import 'dotenv/config';
import { prisma } from './src/utils/prisma';
import { setupDefaultAuditStages } from './src/services/default-audit-stages';

async function main() {
  const force = process.argv.includes('--force');
  const companyIdFilter = process.env.COMPANY_ID || null;

  console.log('[EDIT-015+018] 7 etap (Sapronova) + 1 ostona seed boshlandi');
  if (force) console.log('[EDIT-015+018] --force — mavjud weight + sortOrder qayta yoziladi');

  const companies = companyIdFilter
    ? await prisma.company.findMany({
        where: { id: companyIdFilter },
        select: { id: true, name: true },
      })
    : await prisma.company.findMany({ select: { id: true, name: true } });

  console.log(`[EDIT-015+018] Topildi: ${companies.length} ta kompaniya\n`);

  let totalCreated = 0;
  let totalUpdated = 0;
  let totalSkipped = 0;
  let totalCustomKept = 0;

  for (const company of companies) {
    console.log(`\n── Kompaniya: ${company.name} (${company.id}) ──`);
    const res = await setupDefaultAuditStages(company.id, { force });

    if (res.parentCreated) {
      console.log(`  [create:parent] "Sotuv" CriteriaCategory yaratildi`);
    }
    for (const c of res.created) {
      console.log(
        `  [create] "${c.name}" (sort=${c.sortOrder}, weight=${c.weight}%)`,
      );
    }
    for (const u of res.updated) {
      const parts: string[] = [];
      if (u.from.weight !== u.to.weight) {
        parts.push(`weight ${u.from.weight ?? 'null'} → ${u.to.weight}%`);
      }
      if (u.from.sortOrder !== u.to.sortOrder) {
        parts.push(`sortOrder ${u.from.sortOrder ?? 'null'} → ${u.to.sortOrder}`);
      }
      console.log(`  [update] "${u.name}" — ${parts.join(', ')}`);
    }
    for (const name of res.keptCustom) {
      console.log(`  [keep:custom] "${name}" — standartga mos emas, qoldirildi`);
    }

    console.log(
      `  → parent-created=${res.parentCreated ? 'yes' : 'no'}, ` +
        `created=${res.created.length}, updated=${res.updated.length}, ` +
        `skipped=${res.skipped.length}, kept-custom=${res.keptCustom.length}`,
    );

    totalCreated += res.created.length;
    totalUpdated += res.updated.length;
    totalSkipped += res.skipped.length;
    totalCustomKept += res.keptCustom.length;
  }

  console.log('\n[EDIT-015+018] Yakun:');
  console.log(`  Yaratildi:        ${totalCreated}`);
  console.log(`  Yangilandi:       ${totalUpdated}`);
  console.log(`  Tegilmadi:        ${totalSkipped}`);
  console.log(`  Custom qoldirildi: ${totalCustomKept}`);
  console.log(
    "\n  Tavsiya: keyin 'npx ts-node seed-criteria-weights.ts' ishga tushiring — " +
      "Criteria darajasidagi vaznlar ham to'g'rilanadi.",
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
