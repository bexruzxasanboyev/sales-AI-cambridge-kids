/**
 * EDIT-034 — Haftalik Voice Awards Telegram e'loni.
 *
 * Har yakshanba 22:00 Toshkent vaqtida `scheduler.ts` chaqiradi:
 *  1. `generateWeeklyPlaylists(companyId, weekStart)` — `smart-playlists.ts`'da
 *  2. `generateWeeklyAwards(companyId, weekStart)` — `smart-playlists.ts`'da
 *  3. `sendWeeklyAwards(company)` — bu fayldan, Telegram'ga e'lon yuboradi
 *
 * Sprint 1 agent qo'shgan `daily-reports.ts` faylga tegmaymiz —
 * uning ichidagi helper'larni emas, balki `telegram.ts → sendRawMessage`'ni
 * to'g'ridan-to'g'ri ishlatamiz.
 */

import { prisma } from "../utils/prisma";
import { sendRawMessage } from "./telegram";
import { WEEKLY_AWARD_DEFINITIONS, WeeklyAwardCategory } from "./smart-playlists";

interface AwardRow {
  category: string;
  managerId: string | null;
  managerName: string | null;
  audioId: string | null;
  rationale: string | null;
}

/**
 * Berilgan kompaniya uchun haftalik awards xabarini yig'adi va Telegram'ga yuboradi.
 * `WeeklyAward` jadvalida shu hafta uchun yozuvlar bo'lishi kerak.
 */
export async function sendWeeklyAwards(companyId: string, weekStart: Date): Promise<void> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: {
      id: true,
      name: true,
      telegramId: true,
      telegramEnabled: true,
      isActive: true,
    },
  });

  if (!company || !company.isActive || !company.telegramEnabled || !company.telegramId) {
    console.log(`[WeeklyReports] ${companyId}: telegram o'chiq yoki kompaniya aktiv emas`);
    return;
  }

  const awards = await prisma.weeklyAward.findMany({
    where: { companyId, weekStart },
    include: { manager: { select: { id: true, name: true } } },
  });

  if (awards.length === 0) {
    console.log(`[WeeklyReports] ${company.name}: ${weekStart.toISOString()} uchun award topilmadi`);
    return;
  }

  const byCategory = new Map<string, AwardRow>();
  for (const a of awards) {
    byCategory.set(a.category, {
      category: a.category,
      managerId: a.managerId,
      managerName: a.manager?.name || null,
      audioId: a.audioId,
      rationale: a.rationale,
    });
  }

  const dateLabel = formatWeekRange(weekStart);
  const lines: string[] = [];
  lines.push(`🏆 VOICE AWARDS — ${dateLabel}`);
  lines.push(company.name);
  lines.push("");

  for (const def of WEEKLY_AWARD_DEFINITIONS) {
    const a = byCategory.get(def.category);
    if (!a) continue;
    lines.push(`${def.emoji} ${def.name}`);
    if (a.rationale) {
      lines.push(`   ${a.rationale}`);
    } else if (a.managerName) {
      lines.push(`   ${a.managerName}`);
    } else {
      lines.push(`   —`);
    }
    lines.push("");
  }

  lines.push("Tabriklaymiz g'oliblarni! 🎉");
  lines.push("Batafsil — SalesAI > Smart Playlists sahifasida.");

  try {
    await sendRawMessage(company.telegramId, lines.join("\n"));
    console.log(`[WeeklyReports] Awards yuborildi: ${company.name}`);
  } catch (err) {
    console.error(`[WeeklyReports] ${company.name} yuborishda xato:`, (err as Error).message);
  }
}

function formatWeekRange(weekStart: Date): string {
  const end = new Date(weekStart);
  end.setDate(end.getDate() + 6);
  const fmt = (d: Date) => {
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(d.getUTCDate()).padStart(2, "0");
    return `${dd}.${m}.${y}`;
  };
  return `${fmt(weekStart)} — ${fmt(end)}`;
}

/**
 * Yordamchi: kategoriya nomini "human-readable" qaytaradi (frontend va backend uchun).
 */
export function awardCategoryLabel(category: WeeklyAwardCategory | string): string {
  const def = WEEKLY_AWARD_DEFINITIONS.find((d) => d.category === category);
  return def?.name || category;
}
