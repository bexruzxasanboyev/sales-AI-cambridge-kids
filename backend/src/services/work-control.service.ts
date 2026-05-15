/**
 * work-control.service.ts — Sotuvchilar ish vaqti va call statistikasi (EDIT-010/011/013).
 *
 * EDIT-010: WorkSession (check-in/check-out) — formula tushgan_vaqt − kelgan_vaqt
 * EDIT-011: Har sotuvchi uchun jami call duration, unique mijozlar soni, o'rtacha
 * EDIT-013: Sotuvchining o'rtacha kelish/ketish vaqti
 *
 * Toshkent timezone (UTC+5) bo'yicha hisoblanadi.
 */
import { prisma } from "../utils/prisma";

// Toshkent (Asia/Tashkent) — UTC+5, daylight saving yo'q.
export const TASHKENT_OFFSET_MIN = 5 * 60;

/** Daily working hours norm — 7:30 = 450 minut. */
export const WORK_NORM_MINUTES = 450;

/**
 * UTC Date'ni Toshkent vaqtidagi "soat:minut" stringga aylantirish.
 * Masalan: 2026-05-14T04:30:00.000Z → "09:30" (Toshkent 09:30).
 */
export function toTashkentTime(date: Date): string {
  const t = new Date(date.getTime() + TASHKENT_OFFSET_MIN * 60_000);
  return `${String(t.getUTCHours()).padStart(2, "0")}:${String(t.getUTCMinutes()).padStart(2, "0")}`;
}

/**
 * Toshkent vaqti bo'yicha "YYYY-MM-DD" sana stringi.
 */
export function toTashkentDate(date: Date): string {
  const t = new Date(date.getTime() + TASHKENT_OFFSET_MIN * 60_000);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
}

/**
 * Toshkent kun boshlanishi (00:00 UTC+5) va kun oxiri (24:00 UTC+5)'ni UTC Date sifatida qaytaradi.
 * Misol: "2026-05-14" → { startUtc: 2026-05-13T19:00:00Z, endUtc: 2026-05-14T19:00:00Z }
 */
export function tashkentDayBounds(dateStr: string): { startUtc: Date; endUtc: Date } {
  const [y, m, d] = dateStr.split("-").map(Number);
  // 00:00 Toshkent = (00:00 − 5 soat) UTC = (UTC − 5h)
  const startUtc = new Date(Date.UTC(y, (m || 1) - 1, d || 1, -5, 0, 0));
  const endUtc = new Date(startUtc.getTime() + 24 * 60 * 60_000);
  return { startUtc, endUtc };
}

/**
 * Bugungi Toshkent sanasi (YYYY-MM-DD).
 */
export function todayInTashkent(): string {
  return toTashkentDate(new Date());
}

/**
 * Minutlardan "H:MM" formatga (ish vaqti uchun).
 */
export function minutesToHM(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
}

/**
 * Sotuvchi /keldim — yangi WorkSession ochadi.
 * Agar bugun sotuvchi allaqachon check-in qilgan bo'lsa (checkOut=null), uni qaytaradi
 * — ikki marta ochmaymiz.
 */
export async function checkIn(managerId: string, source: "telegram" | "manual" = "telegram") {
  const today = todayInTashkent();
  const { startUtc, endUtc } = tashkentDayBounds(today);

  const existing = await prisma.workSession.findFirst({
    where: {
      managerId,
      checkIn: { gte: startUtc, lt: endUtc },
      checkOut: null,
    },
    orderBy: { checkIn: "desc" },
  });
  if (existing) return { session: existing, alreadyOpen: true };

  const session = await prisma.workSession.create({
    data: {
      managerId,
      checkIn: new Date(),
      source,
    },
  });
  return { session, alreadyOpen: false };
}

/**
 * Sotuvchi /ketdim — bugungi ochiq sessiyani yopadi va totalMinutes ni hisoblaydi.
 * Agar ochiq sessiya bo'lmasa null qaytaradi.
 */
export async function checkOut(managerId: string) {
  const today = todayInTashkent();
  const { startUtc, endUtc } = tashkentDayBounds(today);

  const open = await prisma.workSession.findFirst({
    where: {
      managerId,
      checkIn: { gte: startUtc, lt: endUtc },
      checkOut: null,
    },
    orderBy: { checkIn: "desc" },
  });
  if (!open) return null;

  const now = new Date();
  const totalMin = Math.max(0, Math.round((now.getTime() - open.checkIn.getTime()) / 60_000));
  const updated = await prisma.workSession.update({
    where: { id: open.id },
    data: { checkOut: now, totalMinutes: totalMin },
  });
  return updated;
}

/**
 * Bir menejerning bir sanadagi (Toshkent kuni) WorkSession ro'yxati.
 */
export async function getSessionsForDay(managerId: string, dateStr: string) {
  const { startUtc, endUtc } = tashkentDayBounds(dateStr);
  return prisma.workSession.findMany({
    where: {
      managerId,
      checkIn: { gte: startUtc, lt: endUtc },
    },
    orderBy: { checkIn: "asc" },
  });
}

/**
 * Bir menejerning sana oralig'idagi sessiyalari.
 */
export async function getSessionsRange(managerId: string, fromUtc: Date, toUtc: Date) {
  return prisma.workSession.findMany({
    where: {
      managerId,
      checkIn: { gte: fromUtc, lt: toUtc },
    },
    orderBy: { checkIn: "asc" },
  });
}

/**
 * Manager uchun o'rtacha kelish/ketish vaqti (EDIT-013).
 * faqat checkOut bor sessiyalar hisobga olinadi.
 *
 * Qaytaradi:
 *   - avgCheckInMinutes: 0..1439 (Toshkent soat × 60 + minut o'rtachasi)
 *   - avgCheckOutMinutes
 *   - avgWorkMinutes
 *   - sessionCount
 */
export async function getAverages(
  managerId: string,
  fromUtc?: Date,
  toUtc?: Date,
): Promise<{
  avgCheckInMinutes: number | null;
  avgCheckOutMinutes: number | null;
  avgWorkMinutes: number | null;
  sessionCount: number;
}> {
  const where: any = { managerId, checkOut: { not: null } };
  if (fromUtc || toUtc) {
    where.checkIn = {};
    if (fromUtc) where.checkIn.gte = fromUtc;
    if (toUtc) where.checkIn.lt = toUtc;
  }
  const sessions = await prisma.workSession.findMany({
    where,
    select: { checkIn: true, checkOut: true, totalMinutes: true },
  });

  if (sessions.length === 0) {
    return {
      avgCheckInMinutes: null,
      avgCheckOutMinutes: null,
      avgWorkMinutes: null,
      sessionCount: 0,
    };
  }

  let inSum = 0;
  let outSum = 0;
  let workSum = 0;
  for (const s of sessions) {
    const inT = new Date(s.checkIn.getTime() + TASHKENT_OFFSET_MIN * 60_000);
    inSum += inT.getUTCHours() * 60 + inT.getUTCMinutes();
    const outT = new Date(s.checkOut!.getTime() + TASHKENT_OFFSET_MIN * 60_000);
    outSum += outT.getUTCHours() * 60 + outT.getUTCMinutes();
    workSum += s.totalMinutes ?? Math.round((s.checkOut!.getTime() - s.checkIn.getTime()) / 60_000);
  }
  const n = sessions.length;
  return {
    avgCheckInMinutes: Math.round(inSum / n),
    avgCheckOutMinutes: Math.round(outSum / n),
    avgWorkMinutes: Math.round(workSum / n),
    sessionCount: n,
  };
}

/**
 * Minutlarni Toshkent vaqtidagi "HH:MM" formatga.
 * 570 → "09:30"
 */
export function minutesToTimeOfDay(min: number | null): string | null {
  if (min === null || min === undefined) return null;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// EDIT-011 — Call duration + unique mijozlar
// ─────────────────────────────────────────────────────────────────────────────

export interface ManagerCallStats {
  managerId: string;
  totalDurationSec: number;
  totalCalls: number;
  uniqueClients: number;
  avgPerClientSec: number; // jami_duration / unique_clients
}

/**
 * Menejer uchun (yoki kompaniya bo'yicha hammasi) — sana oralig'ida
 * jami call duration, unique mijozlar va o'rtacha hisoblash.
 *
 * AudioFile.duration (soniyalar) va phoneNumber dan foydalanamiz.
 * Mavjud field — yangi DB column shart emas.
 */
export async function getCallStats(opts: {
  companyId: string;
  managerId?: string;
  fromUtc?: Date;
  toUtc?: Date;
}): Promise<ManagerCallStats[]> {
  const where: any = { companyId: opts.companyId };
  if (opts.managerId) where.managerId = opts.managerId;
  if (opts.fromUtc || opts.toUtc) {
    where.callDate = {};
    if (opts.fromUtc) where.callDate.gte = opts.fromUtc;
    if (opts.toUtc) where.callDate.lt = opts.toUtc;
  }

  const audios = await prisma.audioFile.findMany({
    where,
    select: { managerId: true, duration: true, phoneNumber: true },
  });

  // Manager bo'yicha guruhlab — duration va unique phone.
  const byManager = new Map<string, { dur: number; calls: number; phones: Set<string> }>();
  for (const a of audios) {
    if (!a.managerId) continue;
    const entry = byManager.get(a.managerId) ?? { dur: 0, calls: 0, phones: new Set<string>() };
    entry.dur += a.duration ?? 0;
    entry.calls += 1;
    if (a.phoneNumber) entry.phones.add(a.phoneNumber);
    byManager.set(a.managerId, entry);
  }

  const result: ManagerCallStats[] = [];
  for (const [managerId, v] of byManager) {
    const uniq = v.phones.size;
    result.push({
      managerId,
      totalDurationSec: v.dur,
      totalCalls: v.calls,
      uniqueClients: uniq,
      avgPerClientSec: uniq > 0 ? Math.round(v.dur / uniq) : 0,
    });
  }
  return result;
}

/**
 * Soniyani "H:MM:SS" yoki "MM:SS" stringga.
 */
export function secondsToHMS(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  return `${m}:${String(ss).padStart(2, "0")}`;
}
