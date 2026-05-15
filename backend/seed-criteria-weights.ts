/**
 * EDIT-019 — Audit weight bug fix.
 *
 * DB tuzilmasi: CriteriaCategory ("Sotuv" / "Qayta qo'ng'iroq" / "Boshqa") →
 * Criteria (Salomlashish, Ehtiyojni aniqlash, ..., Bosim o'tkazish).
 * Audit etaplari aslida `Criteria` darajasida saqlanadi.
 *
 * Bu skript:
 *  1) Har kompaniya `Criteria.weight`'ni Sapronova jadvali bo'yicha to'ldiradi
 *     (Criteria.name'dagi pattern asosida).
 *  2) Shu bilan birga `CriteriaCategory.weight` (yangi field) — agar kompaniya
 *     keyinroq alohida etap-darajasidagi kategoriya yaratishni xohlasa, bo'sh
 *     qoladi (null = backward compatible — faqat Criteria.weight ishlatiladi).
 *
 * Sapronova jadvali (EDIT-015 / EDIT-019):
 *   Salomlashish               15%
 *   Tanishuv etaplari          5-10%
 *   Mijozni aniqlash           10%
 *   Ehtiyojni aniqlash         15%
 *   Kurs taqdimoti             15%
 *   E'tirozlar bilan ishlash   60%   (kritik)
 *   Kelishuv + Bosim           100%  (kritik)
 *   Aktiv tinglash (bonus)     15%
 *
 * Ishlatish:
 *   cd backend
 *   npx ts-node seed-criteria-weights.ts                # barcha kompaniyalar
 *   COMPANY_ID=cmnip... npx ts-node seed-criteria-weights.ts
 *   npx ts-node seed-criteria-weights.ts --force        # mavjud vaznlarni HAM
 *
 * Idempotent — qayta ishga tushirsa, faqat null bo'lganlarni to'ldiradi (--force'siz).
 */
import 'dotenv/config';
import { prisma } from './src/utils/prisma';

// Pattern → vazn (%). Birinchi mos pattern ishlatiladi.
const WEIGHT_RULES: Array<{ patterns: string[]; weight: number; label: string }> = [
  { patterns: ['kelishuv', 'bosim', 'yakunla', 'closing', 'yopish'], weight: 100, label: 'Kelishuv + Bosim (kritik)' },
  { patterns: ["e'tiroz", 'etiroz', 'objection'], weight: 60, label: "E'tirozlar bilan ishlash (kritik)" },
  { patterns: ['kontekst eslat', 'kontekstni eslat'], weight: 15, label: 'Kontekstni eslatish' },
  { patterns: ['ehtiyoj', 'soprano'], weight: 15, label: 'Ehtiyoj aniqlash' },
  { patterns: ['taqdim', 'mahsulot taqdim', 'kurs taqdim', 'taqdimot'], weight: 15, label: 'Taqdimot' },
  { patterns: ['mahsulot tushuntir', 'mahsulotni tushuntir'], weight: 15, label: 'Mahsulot taqdimoti' },
  { patterns: ['salomlash', 'kirish', 'suhbatni boshlash'], weight: 15, label: 'Salomlashish' },
  { patterns: ['aktiv tinglash', 'tinglash'], weight: 15, label: 'Aktiv tinglash' },
  { patterns: ['mijozni aniqla', 'qaytib bera', 'kim haqida'], weight: 10, label: 'Mijozni aniqlash' },
  { patterns: ['tanishuv etap', 'small talk'], weight: 7, label: 'Tanishuv etaplari' },
  { patterns: ['yangi sabab', 'sabab bilan chiqish'], weight: 10, label: 'Yangi sabab bilan chiqish' },
  { patterns: ['qaror holatini', 'qaror'], weight: 15, label: 'Qaror holatini aniqlash' },
  { patterns: ["qo'shimcha ehtiyoj"], weight: 10, label: "Qo'shimcha ehtiyoj" },
  { patterns: ['yechim taqdim', 'yechim'], weight: 15, label: 'Yechim taqdim etish' },
  { patterns: ['kayfiyat'], weight: 7, label: 'Kayfiyati' },
  { patterns: ['keyingi qadam'], weight: 30, label: 'Keyingi qadam' },
];

function findWeightForName(rawName: string): { weight: number | null; label: string | null } {
  const name = rawName.trim().toLowerCase();
  for (const rule of WEIGHT_RULES) {
    if (rule.patterns.some((p) => name.includes(p))) {
      return { weight: rule.weight, label: rule.label };
    }
  }
  return { weight: null, label: null };
}

async function main() {
  const force = process.argv.includes('--force');
  const companyIdFilter = process.env.COMPANY_ID || null;

  const where = companyIdFilter
    ? { category: { companyId: companyIdFilter } }
    : {};
  const criteria = await prisma.criteria.findMany({
    where,
    select: {
      id: true,
      name: true,
      weight: true,
      categoryId: true,
      category: { select: { name: true, companyId: true } },
    },
    orderBy: [{ category: { companyId: 'asc' } }, { sortOrder: 'asc' }],
  });

  console.log(`[EDIT-019] Topildi: ${criteria.length} ta Criteria`);
  if (force) console.log('[EDIT-019] --force — mavjud vaznlar HAM qayta yoziladi');

  let updated = 0;
  let skippedNoMatch = 0;
  let skippedSame = 0;

  for (const c of criteria) {
    const { weight, label } = findWeightForName(c.name);

    if (weight === null) {
      skippedNoMatch++;
      console.log(`  [skip:no-match] company=${c.category.companyId} "${c.name}"`);
      continue;
    }

    if (!force && c.weight === weight) {
      skippedSame++;
      continue;
    }

    if (!force && c.weight && c.weight !== 20) {
      // 20 — default. Agar admin allaqachon o'zgartirib qo'ygan bo'lsa,
      // --force'siz tegmaymiz.
      console.log(
        `  [skip:custom] company=${c.category.companyId} "${c.name}" — admin set ${c.weight}% (Sapronova ${weight}%)`,
      );
      continue;
    }

    await prisma.criteria.update({
      where: { id: c.id },
      data: { weight },
    });
    console.log(
      `  [set] company=${c.category.companyId} cat="${c.category.name}" "${c.name}" ${c.weight}% → ${weight}% (${label})`,
    );
    updated++;
  }

  console.log('\n[EDIT-019] Yakun:');
  console.log(`  Yangilangan: ${updated}`);
  console.log(`  Allaqachon to'g'ri: ${skippedSame}`);
  console.log(`  Pattern topilmadi (qo'lda qo'yiladi): ${skippedNoMatch}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
