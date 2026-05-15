// ─────────────────────────────────────────────────────────────────────────────
// EDIT-014 — Jarima (kech qolish/kelmaslik) hisoblovchi.
//
// Asosiy ish oqimi:
//   1) Berilgan kun uchun barcha aktiv kompaniyalarni aylanib chiqamiz.
//   2) Kompaniyaning JarimaRule'idan workStartTime, delayThresholdMin, ratePerMin
//      va absenceFee'ni olamiz (rule yo'q yoki isActive=false bo'lsa o'tkazib yuboramiz).
//   3) Har aktiv sotuvchi uchun shu kunning check-in vaqtini aniqlaymiz:
//        a) Birinchi tanlov — WorkSession.checkIn (EDIT-010 — agar mavjud bo'lsa).
//        b) Fallback — AudioFile.callDate yoki AudioFile.createdAt birinchi audio
//           shu kun bo'yicha (sotuvchi audio yozgan demak ishga kelgan).
//   4) Hisoblanadi:
//        - delayMin = checkIn_minute_of_day - workStartTime_minute_of_day
//        - Agar delayMin <= delayThresholdMin → jarima 0 (yumshoq grace period).
//        - Agar delayMin > delayThresholdMin → amount = delayMin * ratePerMin.
//        - Agar check-in topilmasa (umuman kelmagan) → amount = absenceFee (yoki 0).
//   5) JarimaRecord upsert (managerId, date unique).
//
// Toshkent timezone qo'llaniladi — UTC+5. Kunning boshi UTC 19:00 (oldingi kun).
// `workStartTime` "HH:MM" — kun ichidagi minutga aylantiriladi (Toshkent vaqti).
// ─────────────────────────────────────────────────────────────────────────────
import { prisma } from "../utils/prisma";

const TASHKENT_OFFSET_MIN = 5 * 60; // UTC+5 → 300 minut

/**
 * "HH:MM" → minutdan yarim tunidan (Toshkent vaqti).
 * Noto'g'ri formatda 9:00 (540) qaytaradi.
 */
export function parseWorkStartTime(hhmm: string | null | undefined): number {
  if (!hhmm) return 540; // 09:00 default
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return 540;
  const hours = Math.max(0, Math.min(23, parseInt(match[1], 10)));
  const minutes = Math.max(0, Math.min(59, parseInt(match[2], 10)));
  return hours * 60 + minutes;
}

/**
 * Berilgan UTC `Date` → Toshkent vaqti bo'yicha kun ichidagi minutga aylantiradi.
 * Misol: 04:00 UTC → 09:00 Toshkent → 540.
 */
export function dateToTashkentMinuteOfDay(d: Date): number {
  const utcMinutes = d.getUTCHours() * 60 + d.getUTCMinutes();
  let tashMinutes = utcMinutes + TASHKENT_OFFSET_MIN;
  // Sutka chegarasini kesib o'tsa (UTC kechqurun → Toshkent ertasi).
  tashMinutes = ((tashMinutes % 1440) + 1440) % 1440;
  return tashMinutes;
}

/**
 * Berilgan kalendar kun (Toshkent vaqti, YYYY-MM-DD) uchun UTC oraliqni qaytaradi.
 * Toshkent kunning boshi = oldingi kun UTC 19:00, kun oxiri = shu kun UTC 19:00.
 */
export function getTashkentDayUtcRange(date: Date): { start: Date; end: Date } {
  // `date` UTC, lekin kalendar kunni Toshkent vaqti bo'yicha aniqlaymiz.
  // Toshkent kunning boshi:
  //   Toshkent 00:00 = UTC 19:00 (oldingi kun).
  const tashYear = date.getUTCFullYear();
  const tashMonth = date.getUTCMonth();
  const tashDate = date.getUTCDate();
  // Toshkent kun boshini UTC'da ifodalash:
  // tashkent_midnight_utc = Date.UTC(year, month, day, 0, 0) - 5*60*60*1000
  const start = new Date(Date.UTC(tashYear, tashMonth, tashDate, 0, 0, 0, 0) - TASHKENT_OFFSET_MIN * 60 * 1000);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start, end };
}

/**
 * Berilgan UTC vaqt uchun Toshkent kun boshini (UTC) qaytaradi.
 * Bu JarimaRecord.date sifatida saqlash uchun ishlatiladi (kanonik kun boshi).
 */
export function getTashkentDayStartUtc(date: Date): Date {
  return getTashkentDayUtcRange(date).start;
}

interface CheckInResult {
  checkInUtc: Date | null;
  source: "worksession" | "audio" | null;
}

/**
 * Berilgan menejer va Toshkent kunning UTC oralig'i uchun birinchi check-in
 * vaqtini (UTC) qaytaradi. WorkSession birinchi tanlov, AudioFile fallback.
 */
async function getCheckInForDay(
  managerId: string,
  rangeStart: Date,
  rangeEnd: Date,
): Promise<CheckInResult> {
  // 1) WorkSession (EDIT-010 — agar mavjud bo'lsa)
  try {
    const session = await prisma.workSession.findFirst({
      where: {
        managerId,
        checkIn: { gte: rangeStart, lt: rangeEnd },
      },
      orderBy: { checkIn: "asc" },
      select: { checkIn: true },
    });
    if (session?.checkIn) {
      return { checkInUtc: session.checkIn, source: "worksession" };
    }
  } catch (err) {
    // WorkSession modeli hali generate qilinmagan bo'lsa (prisma generate kerak),
    // fallback'ga o'tamiz.
    console.warn(
      `[jarima] WorkSession query failed (model not generated?):`,
      (err as Error).message?.substring(0, 120),
    );
  }

  // 2) Fallback — birinchi audio (callDate yoki createdAt)
  const firstAudio = await prisma.audioFile.findFirst({
    where: {
      managerId,
      OR: [
        { callDate: { gte: rangeStart, lt: rangeEnd } },
        {
          callDate: null,
          createdAt: { gte: rangeStart, lt: rangeEnd },
        },
      ],
    },
    orderBy: [{ callDate: "asc" }, { createdAt: "asc" }],
    select: { callDate: true, createdAt: true },
  });

  if (firstAudio) {
    const ts = firstAudio.callDate ?? firstAudio.createdAt;
    if (ts) return { checkInUtc: ts, source: "audio" };
  }

  return { checkInUtc: null, source: null };
}

export interface DailyPenaltyResult {
  companyId: string;
  managerId: string;
  date: Date;
  delayMin: number | null;
  amount: number;
  reason: string | null;
  source: "worksession" | "audio" | "absence";
}

/**
 * Bitta menejer + kun uchun jarima hisoblab JarimaRecord'ga upsert qiladi.
 */
export async function computeManagerPenaltyForDay(args: {
  managerId: string;
  companyId: string;
  date: Date; // istalgan UTC vaqt — shu kun (Toshkent bo'yicha) hisoblanadi
  rule: {
    delayThresholdMin: number;
    ratePerMin: number;
    absenceFee: number | null;
    workStartTime: string;
  };
}): Promise<DailyPenaltyResult | null> {
  const { managerId, companyId, date, rule } = args;
  const { start, end } = getTashkentDayUtcRange(date);
  const dayKey = start; // kanonik kun boshi UTC

  const { checkInUtc, source } = await getCheckInForDay(managerId, start, end);
  const workStartMin = parseWorkStartTime(rule.workStartTime);

  let delayMin: number | null;
  let amount: number;
  let reason: string | null;
  let resolvedSource: "worksession" | "audio" | "absence";

  if (!checkInUtc) {
    // Umuman kelmagan
    delayMin = null;
    amount = rule.absenceFee ?? 0;
    reason = amount > 0 ? "Kelmagan" : "Kelmagan (jarimasiz)";
    resolvedSource = "absence";
  } else {
    const checkInMin = dateToTashkentMinuteOfDay(checkInUtc);
    const raw = checkInMin - workStartMin;
    delayMin = Math.max(0, raw);

    if (delayMin <= rule.delayThresholdMin) {
      amount = 0;
      reason = delayMin === 0 ? "Vaqtida kelgan" : `${delayMin} min kech (chegarada)`;
    } else {
      amount = delayMin * rule.ratePerMin;
      reason = `${delayMin} min kech`;
    }
    resolvedSource = source!;
  }

  await prisma.jarimaRecord.upsert({
    where: { managerId_date: { managerId, date: dayKey } },
    create: {
      managerId,
      date: dayKey,
      delayMin,
      amount,
      reason,
    },
    update: {
      // `paid` qo'lda belgilangan bo'lsa — saqlanadi (paid: bu yerda yangilanmaydi).
      delayMin,
      amount,
      reason,
    },
  });

  return {
    companyId,
    managerId,
    date: dayKey,
    delayMin,
    amount,
    reason,
    source: resolvedSource,
  };
}

/**
 * Berilgan kun uchun (default — bugun) barcha aktiv kompaniyalarning aktiv
 * menejerlari uchun jarimani hisoblaydi. JarimaRule yo'q yoki o'chirilgan
 * kompaniyalar o'tkazib yuboriladi.
 */
export async function calculateDailyPenalties(
  date: Date = new Date(),
): Promise<{ processed: number; companies: number; results: DailyPenaltyResult[] }> {
  console.log(
    `[jarima] calculateDailyPenalties starting for ${date.toISOString()}`,
  );

  const companies = await prisma.company.findMany({
    where: { isActive: true },
    select: { id: true, name: true, jarimaRule: true },
  });

  const results: DailyPenaltyResult[] = [];
  let companyCount = 0;

  for (const company of companies) {
    const rule = company.jarimaRule;
    if (!rule || !rule.isActive) continue;
    companyCount++;

    const managers = await prisma.manager.findMany({
      where: {
        companyId: company.id,
        isActive: true,
        role: "sotuvchi",
      },
      select: { id: true, name: true },
    });

    for (const manager of managers) {
      try {
        const r = await computeManagerPenaltyForDay({
          managerId: manager.id,
          companyId: company.id,
          date,
          rule: {
            delayThresholdMin: rule.delayThresholdMin,
            ratePerMin: rule.ratePerMin,
            absenceFee: rule.absenceFee,
            workStartTime: rule.workStartTime,
          },
        });
        if (r) results.push(r);
      } catch (err) {
        console.error(
          `[jarima] ${company.name} / ${manager.name} xato:`,
          (err as Error).message?.substring(0, 200),
        );
      }
    }
  }

  console.log(
    `[jarima] Done — ${results.length} records yangilandi, ${companyCount} kompaniya`,
  );
  return { processed: results.length, companies: companyCount, results };
}

/**
 * Belgilangan oraliq uchun batch backfill (admin "Qayta hisoblash" tugmasi uchun).
 */
export async function backfillPenalties(args: {
  companyId?: string;
  fromDate: Date;
  toDate: Date;
}): Promise<number> {
  const { fromDate, toDate } = args;
  let processed = 0;
  const cursor = new Date(fromDate);
  while (cursor < toDate) {
    const res = await calculateDailyPenalties(new Date(cursor));
    processed += res.processed;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return processed;
}
