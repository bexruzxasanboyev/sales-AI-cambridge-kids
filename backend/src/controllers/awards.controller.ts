/**
 * EDIT-034 — Haftalik Voice Awards REST endpoints.
 *
 * - GET /api/awards/definitions       — kategoriya ro'yxati
 * - GET /api/awards?weekStart=...     — hafta g'oliblari
 * - POST /api/awards/announce?weekStart=...  — admin qo'lda Telegram'ga yuborish
 */

import { Request, Response } from "express";
import { success, error } from "../utils/response";
import { prisma } from "../utils/prisma";
import {
  WEEKLY_AWARD_DEFINITIONS,
  generateWeeklyAwards,
  getWeekStart,
} from "../services/smart-playlists";
import { sendWeeklyAwards } from "../services/weekly-reports";

export const getAwardDefinitions = async (_req: Request, res: Response) => {
  success(res, { definitions: WEEKLY_AWARD_DEFINITIONS });
};

export const getWeeklyAwards = async (req: Request, res: Response) => {
  const companyId = req.companyId;
  if (!companyId) {
    error(res, "Kompaniya aniqlanmadi", 401);
    return;
  }

  const weekStart = parseWeekStart(req.query.weekStart as string | undefined);

  const awards = await prisma.weeklyAward.findMany({
    where: { companyId, weekStart },
    include: { manager: { select: { id: true, name: true } } },
  });

  // Audio link uchun (best_call)
  const audioIds = awards.map((a) => a.audioId).filter((id): id is string => !!id);
  const audios = audioIds.length
    ? await prisma.audioFile.findMany({
        where: { id: { in: audioIds }, companyId },
        select: {
          id: true,
          phoneNumber: true,
          callDate: true,
          duration: true,
          analysis: { select: { overallScore: true } },
        },
      })
    : [];
  const audioById = new Map(audios.map((a) => [a.id, a]));

  const result = awards.map((a) => {
    const audio = a.audioId ? audioById.get(a.audioId) : null;
    return {
      id: a.id,
      category: a.category,
      managerId: a.managerId,
      managerName: a.manager?.name || null,
      audioId: a.audioId,
      rationale: a.rationale,
      meta: a.meta,
      audio: audio
        ? {
            id: audio.id,
            phoneNumber: audio.phoneNumber,
            callDate: audio.callDate?.toISOString() || null,
            duration: audio.duration,
            score: audio.analysis?.overallScore ?? null,
          }
        : null,
    };
  });

  success(res, {
    weekStart: weekStart.toISOString().slice(0, 10),
    definitions: WEEKLY_AWARD_DEFINITIONS,
    awards: result,
  });
};

/**
 * POST /api/awards/announce?weekStart=YYYY-MM-DD
 * Admin/ROP qo'lda Telegram'ga e'lon yuboradi (avtomat cron tashqari, debug).
 * Agar shu hafta uchun awards yo'q bo'lsa — avval generatsiya qiladi.
 */
export const announceAwards = async (req: Request, res: Response) => {
  const companyId = req.companyId;
  if (!companyId) {
    error(res, "Kompaniya aniqlanmadi", 401);
    return;
  }
  if (req.userRole !== "company") {
    error(res, "Bu amal uchun ruxsat yo'q", 403);
    return;
  }

  const weekStart = parseWeekStart(req.query.weekStart as string | undefined);

  try {
    const existing = await prisma.weeklyAward.count({ where: { companyId, weekStart } });
    if (existing === 0) {
      await generateWeeklyAwards(companyId, weekStart);
    }
    await sendWeeklyAwards(companyId, weekStart);
    success(res, { weekStart: weekStart.toISOString().slice(0, 10), sent: true });
  } catch (err) {
    console.error("[awards] announce error:", err);
    error(res, "Telegram e'lonida xato", 500);
  }
};

// ─── Helper ──────────────────────────────────────────────────────────────

function parseWeekStart(raw?: string): Date {
  if (raw) {
    const parts = raw.split("-").map(Number);
    if (parts.length === 3 && parts.every((n) => !isNaN(n))) {
      const [y, m, d] = parts;
      const d0 = new Date(Date.UTC(y, m - 1, d));
      return alignToMonday(d0);
    }
  }
  return getWeekStart(new Date());
}

function alignToMonday(d: Date): Date {
  const dow = d.getUTCDay();
  const daysSinceMonday = (dow + 6) % 7;
  const aligned = new Date(d);
  aligned.setUTCDate(aligned.getUTCDate() - daysSinceMonday);
  aligned.setUTCHours(0, 0, 0, 0);
  return aligned;
}
