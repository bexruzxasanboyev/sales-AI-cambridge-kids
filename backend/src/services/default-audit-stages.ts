/**
 * EDIT-015 + EDIT-018 — 7 etap (Sapronova) + 1 ostona standart audit etaplari.
 *
 * DB tuzilmasi (eskidan davom etadigan):
 *   CriteriaCategory ("Sotuv" / "Qayta qo'ng'iroq" / "Boshqa") — 1-darajali parent
 *     → Criteria — aslida audit ETAPLARI shu yerda saqlanadi.
 *
 * Shuning uchun bu modul:
 *   1. Har kompaniyada "Sotuv" CriteriaCategory mavjudligini ta'minlaydi.
 *      (Yo'q bo'lsa yaratadi, sortOrder=1, weight=null — legacy fallback.)
 *   2. "Sotuv" ichida 7 ta asosiy etap + 1 ostona Criteria'larini yaratadi
 *      (mavjud nom orqali match qilinmasa).
 *   3. Mavjud Criteria'larning `weight + sortOrder` fieldlarini Sapronova
 *      jadvaliga moslab to'g'rilaydi — faqat null bo'lsa (yoki `--force`).
 *
 * Mavjud `seed-criteria-weights.ts` bilan TO'LIQ MOSLIK:
 *   - `seed-criteria-weights.ts` Criteria.weight'ni Sapronova jadvalidan
 *     to'ldiradi (mavjud Criteria nomi bo'yicha pattern match).
 *   - Bu modul esa yetishmaydigan Criteria'larni YARATADI + sortOrder'ni
 *     standart 1..8 jadvaliga moslab qo'yadi.
 *
 * Ikkalasi bir-birini to'ldiradi: avval "setup-default-stages" yaratadi,
 * keyin "seed-criteria-weights" mavjud (custom) nomlardagi vaznlarni ham
 * tuzatadi.
 *
 * Markaziy joy:
 *   - `DEFAULT_STAGES` ro'yxati: 7 + 1.
 *   - `setupDefaultAuditStages(companyId, { force })` — service entry.
 *
 * Bu modulni ishlatadigan joylar:
 *   - `backend/seed-default-audit-stages.ts` — CLI seed skripti.
 *   - `backend/src/controllers/criteria.controller.ts` — admin endpoint
 *     (`POST /api/criteria/setup-default-stages` va
 *     `POST /api/audit/setup-default-stages`).
 */
import { prisma } from '../utils/prisma';

export interface DefaultStage {
  /** Criteria.name — DB'ga shu nom yoziladi. */
  name: string;
  /** Criteria.description — UI'da ko'rinadigan tavsif. */
  description: string;
  /** Criteria.weight (%) — Sapronova jadvali bo'yicha. */
  weight: number;
  /** Criteria.sortOrder — UI tartibi + AI prompt tartibi. */
  sortOrder: number;
  /** Boshqa qabul qilinishi mumkin bo'lgan nomlar — name match qilish uchun. */
  aliases?: string[];
  /** 8-etap (ostona) belgisi — finalizatsiya etapi. */
  threshold?: boolean;
}

/**
 * Sapronova 7+1 standart jadval. Tartib MUHIM — sortOrder shu yerda.
 * EDIT-015 (1-7) + EDIT-018 (8 ostona).
 */
export const DEFAULT_STAGES: DefaultStage[] = [
  {
    name: 'Salomlashish',
    description:
      "Salom + o'zini tanishtirish + kompaniya nomi + familiya. Ovoz toni va kayfiyat.",
    weight: 15,
    sortOrder: 1,
    aliases: ['salomlash', 'kirish', 'suhbatni boshlash', 'tanishtirish'],
  },
  {
    name: 'Tanishuv etaplari',
    description:
      'Mayda qadamlar: "vaqtingiz bormi?", "gaplashsak bo\'ladimi?", small talk, kayfiyat.',
    weight: 7, // 5-10% oraliqdan o'rtacha
    sortOrder: 2,
    aliases: ['tanishuv', 'small talk', 'kayfiyat'],
  },
  {
    name: 'Mijozni aniqlash',
    description:
      '"Kim haqida ma\'lumot bera olasizmi?" — mijoz, qaror qabul qiluvchi, kontekst.',
    weight: 10,
    sortOrder: 3,
    aliases: ['mijozni aniqla', 'kim haqida', 'qaror holatini'],
  },
  {
    name: 'Ehtiyoj aniqlash + Aktiv tinglash',
    description:
      "SOPRANO discovery: situation, objective, problem, resources, alternatives, need, outcome. " +
      "Aktiv tinglash — 'aha', sochma, mijoz so'zini takrorlash. Ortiqcha vazn/qiynalish savollari.",
    weight: 15,
    sortOrder: 4,
    aliases: ['ehtiyoj', 'soprano', 'aktiv tinglash', 'tinglash'],
  },
  {
    name: 'Kursni taqdimot',
    description:
      "Kurs/mahsulot taqdimoti: kurs nima beradi, ekspert, afzalliklar, maqsad va foyda. " +
      "Mijoz tilida (siz/aka/opa) + qiziqishlariga moslab.",
    weight: 15,
    sortOrder: 5,
    aliases: ['taqdim', 'taqdimot', 'mahsulot taqdim', 'kurs taqdim'],
  },
  {
    name: "E'tirozlar bilan ishlash",
    description:
      "E'tirozlar: 'qimmat ekan', 'kividan yozishim kerak', 'o'ylab ko'raman'. " +
      "Looping, Mirror, Tie-Down texnikalari. Konkret yechim taqdim etish.",
    weight: 60, // kritik
    sortOrder: 6,
    aliases: ["e'tiroz", 'etiroz', 'objection'],
  },
  {
    name: 'Kelishuv + Bosim',
    description:
      "To'liq/qisman to'lovga kelishuv. To'lov ma'lumotini yuborish. Tezroq qaror texnikasi. " +
      "Specific time + reason + commitment ('kelishdik', 'yaxshi').",
    weight: 100, // kritik
    sortOrder: 7,
    aliases: ['kelishuv', 'bosim', 'yakunla', 'closing', 'yopish'],
  },
  // ── 8-etap: Ostona (EDIT-018) ─────────────────────────────────────────────
  {
    name: 'Ostona',
    description:
      "Yakuniy follow-up scheduling: keyingi qadam aniq vaqti, javobni kim kim'ga yuboradi, " +
      "qaysi kanal (Telegram/SMS). Suhbat oxiri pasportini yopish, xayrlashuv.",
    weight: 5,
    sortOrder: 8,
    aliases: [
      'ostona',
      'follow-up',
      'followup',
      'finalizatsiya',
      'yakuniy',
      'keyingi qadam',
      'xayrlashish',
    ],
    threshold: true,
  },
];

/**
 * `getCriteriaPrompt` da targetCategoryName "Sotuv" / "Qayta qo'ng'iroq" / "Boshqa"
 * bo'lib ishlaydi. Bu standart parent ham mavjudligini ta'minlaymiz.
 */
const SOTUV_PARENT_NAME = 'Sotuv';

/** Mavjud Criteria.name → DEFAULT_STAGES'dan moslashtirilgan etap (yoki null). */
export function matchExistingStage(rawName: string): DefaultStage | null {
  const name = rawName.trim().toLowerCase();
  for (const stage of DEFAULT_STAGES) {
    if (stage.name.toLowerCase() === name) return stage;
    if (stage.aliases?.some((alias) => name.includes(alias))) return stage;
  }
  return null;
}

export interface SetupResult {
  companyId: string;
  /** "Sotuv" parent CriteriaCategory — yangi yaratilgan bo'lsa true. */
  parentCreated: boolean;
  /** Yangi yaratilgan etaplar (Criteria). */
  created: { name: string; weight: number; sortOrder: number }[];
  /** Yangilangan etaplar — weight/sortOrder o'zgardi. */
  updated: {
    name: string;
    from: { weight: number | null; sortOrder: number | null };
    to: { weight: number; sortOrder: number };
  }[];
  /** Standartga mos, lekin allaqachon to'g'ri qo'yilgan etaplar. */
  skipped: string[];
  /** Mavjud, standartga mos kelmagan custom Criteria nomlari. */
  keptCustom: string[];
}

/**
 * Bir kompaniya uchun 7+1 standart audit etaplarini yaratadi/yangilaydi.
 *
 * Strukturasi:
 *   "Sotuv" CriteriaCategory (parent — agar yo'q bo'lsa yaratiladi)
 *     → 7 ta etap Criteria + 1 ostona Criteria.
 *
 * Idempotent:
 *  - Yo'q etaplarni yaratadi (DEFAULT_STAGES dan).
 *  - Mavjud etaplarning `weight` 20 (default) bo'lsa to'ldiradi (force bilan har doim).
 *    20 = `Criteria.weight @default(20)` — admin o'zgartirmagan signal.
 *  - Mavjud etaplarning `sortOrder` null/0 bo'lsa to'g'rilaydi (force bilan har doim).
 *  - Standartga mos kelmagan custom Criteria'larga TEGMAYDI.
 */
export async function setupDefaultAuditStages(
  companyId: string,
  opts: { force?: boolean } = {},
): Promise<SetupResult> {
  const force = !!opts.force;
  const result: SetupResult = {
    companyId,
    parentCreated: false,
    created: [],
    updated: [],
    skipped: [],
    keptCustom: [],
  };

  // 1) "Sotuv" parent CriteriaCategory — mavjud bo'lmasa yaratamiz
  let parent = await prisma.criteriaCategory.findFirst({
    where: { companyId, name: SOTUV_PARENT_NAME },
    select: { id: true },
  });

  if (!parent) {
    parent = await prisma.criteriaCategory.create({
      data: {
        name: SOTUV_PARENT_NAME,
        description:
          '7 etap (Sapronova) + 1 ostona — sotuv qo\'ng\'iroqlarining standart audit ' +
          "kategoriyalari. Etaplar 'Criteria' darajasida saqlanadi.",
        companyId,
        sortOrder: 1,
        // weight=null — Criteria darajasidagi weight'lar to'liq saqlanadi
        // (eski xulq bilan moslik).
      },
      select: { id: true },
    });
    result.parentCreated = true;
  }

  // 2) "Sotuv" ichidagi mavjud Criteria'larni o'qiymiz
  const existingCriteria = await prisma.criteria.findMany({
    where: { categoryId: parent.id },
    select: { id: true, name: true, weight: true, sortOrder: true },
  });

  // 3) Mavjudlardan standartga moslarini topish
  const stageToExisting = new Map<string, typeof existingCriteria[number]>();
  const matchedExistingIds = new Set<string>();

  for (const ex of existingCriteria) {
    const stage = matchExistingStage(ex.name);
    if (stage && !stageToExisting.has(stage.name)) {
      stageToExisting.set(stage.name, ex);
      matchedExistingIds.add(ex.id);
    }
  }

  // 4) Har standart etap uchun create/update
  for (const stage of DEFAULT_STAGES) {
    const ex = stageToExisting.get(stage.name);

    if (!ex) {
      await prisma.criteria.create({
        data: {
          name: stage.name,
          description: stage.description,
          weight: stage.weight,
          sortOrder: stage.sortOrder,
          categoryId: parent.id,
        },
      });
      result.created.push({
        name: stage.name,
        weight: stage.weight,
        sortOrder: stage.sortOrder,
      });
      continue;
    }

    // weight=20 — Criteria.weight default. Admin o'zgartirmagan signal.
    const needWeight = ex.weight === 20 || force;
    const needSort = !ex.sortOrder || ex.sortOrder === 0 || force;

    if (!needWeight && !needSort) {
      result.skipped.push(stage.name);
      continue;
    }

    const updateData: { weight?: number; sortOrder?: number } = {};
    if (needWeight) updateData.weight = stage.weight;
    if (needSort) updateData.sortOrder = stage.sortOrder;

    await prisma.criteria.update({
      where: { id: ex.id },
      data: updateData,
    });
    result.updated.push({
      name: stage.name,
      from: { weight: ex.weight, sortOrder: ex.sortOrder ?? null },
      to: { weight: stage.weight, sortOrder: stage.sortOrder },
    });
  }

  // 5) Standartga mos kelmagan custom Criteria'lar — log uchun
  for (const ex of existingCriteria) {
    if (matchedExistingIds.has(ex.id)) continue;
    result.keptCustom.push(ex.name);
  }

  return result;
}
