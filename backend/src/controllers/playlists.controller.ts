import { Request, Response } from "express";
import { success, error } from "../utils/response";
import { prisma } from "../utils/prisma";
import {
  getPlaylist,
  PLAYLIST_DEFINITIONS,
  PlaylistKey,
  WEEKLY_PLAYLIST_DEFINITIONS,
  WeeklyPlaylistCategory,
  generateWeeklyPlaylists,
  generateWeeklyAwards,
  getWeekStart,
} from "../services/smart-playlists";

// ─── Real-time playlist'lar (B3-6, mavjud) ────────────────────────────────

export const getDefinitions = async (_req: Request, res: Response) => {
  success(res, { playlists: PLAYLIST_DEFINITIONS });
};

export const getPlaylistItems = async (req: Request, res: Response) => {
  const companyId = req.companyId;
  if (!companyId) {
    error(res, "Kompaniya aniqlanmadi", 401);
    return;
  }

  const key = req.params.key as PlaylistKey;
  const valid = PLAYLIST_DEFINITIONS.some((p) => p.key === key);
  if (!valid) {
    error(res, "Noma'lum playlist", 400);
    return;
  }

  const managerId = (req.query.managerId as string) || undefined;
  const limit = parseInt(req.query.limit as string) || 30;

  const result = await getPlaylist(companyId, key, { managerId, limit });
  success(res, result);
};

// ─── EDIT-033 — Haftalik snapshot playlist'lar ───────────────────────────

/**
 * GET /api/playlists/weekly/definitions
 * Haftalik kategoriya ro'yxati (8 ta) — frontend tab/cardlar uchun.
 */
export const getWeeklyDefinitions = async (_req: Request, res: Response) => {
  success(res, { definitions: WEEKLY_PLAYLIST_DEFINITIONS });
};

/**
 * GET /api/playlists/weekly?weekStart=YYYY-MM-DD
 * Berilgan hafta uchun barcha kategoriya snapshot'lari (audioIds va meta).
 * Agar weekStart berilmasa, eng so'nggi yakshanba (hozirgi hafta — dushanba 00:00 Toshkent).
 */
export const getWeeklyPlaylists = async (req: Request, res: Response) => {
  const companyId = req.companyId;
  if (!companyId) {
    error(res, "Kompaniya aniqlanmadi", 401);
    return;
  }

  const weekStart = parseWeekStart(req.query.weekStart as string | undefined);

  const playlists = await prisma.smartPlaylist.findMany({
    where: { companyId, weekStart },
    orderBy: { category: "asc" },
  });

  // Audio metadata'larni populate qilamiz (top item preview)
  const allAudioIds = Array.from(new Set(playlists.flatMap((p) => p.audioIds)));
  const audios = allAudioIds.length
    ? await prisma.audioFile.findMany({
        where: { id: { in: allAudioIds }, companyId },
        select: {
          id: true,
          phoneNumber: true,
          duration: true,
          callDate: true,
          isSale: true,
          managerId: true,
          manager: { select: { name: true } },
          analysis: {
            select: {
              overallScore: true,
              summary: true,
              objections: true,
            },
          },
        },
      })
    : [];
  const audioById = new Map(audios.map((a) => [a.id, a]));

  const result = playlists.map((p) => {
    const items = p.audioIds.map((id) => {
      const a = audioById.get(id);
      if (!a) return null;
      const objs = (a.analysis?.objections as Array<{ type: string; count: number }>) || [];
      const topObjection = objs.sort((x, y) => (y.count || 0) - (x.count || 0))[0]?.type || null;
      return {
        audioFileId: a.id,
        callDate: a.callDate?.toISOString() || null,
        managerId: a.managerId,
        managerName: a.manager?.name || null,
        phoneNumber: a.phoneNumber,
        duration: a.duration,
        score: a.analysis?.overallScore ?? null,
        summary: a.analysis?.summary?.slice(0, 200) || null,
        isSale: a.isSale || false,
        topObjection,
      };
    }).filter(Boolean);

    return {
      id: p.id,
      category: p.category,
      rationale: p.rationale,
      meta: p.meta,
      count: items.length,
      items,
    };
  });

  success(res, {
    weekStart: weekStart.toISOString().slice(0, 10),
    definitions: WEEKLY_PLAYLIST_DEFINITIONS,
    playlists: result,
  });
};

/**
 * GET /api/playlists/weekly/:id/audios
 * Bitta playlist ichidagi audio'lar — to'liq populate (audio detail page link uchun).
 */
export const getWeeklyPlaylistAudios = async (req: Request, res: Response) => {
  const companyId = req.companyId;
  if (!companyId) {
    error(res, "Kompaniya aniqlanmadi", 401);
    return;
  }

  const id = req.params.id;
  const playlist = await prisma.smartPlaylist.findUnique({ where: { id } });
  if (!playlist || playlist.companyId !== companyId) {
    error(res, "Playlist topilmadi", 404);
    return;
  }

  if (playlist.audioIds.length === 0) {
    success(res, { id, category: playlist.category, items: [] });
    return;
  }

  const audios = await prisma.audioFile.findMany({
    where: { id: { in: playlist.audioIds }, companyId },
    select: {
      id: true,
      phoneNumber: true,
      duration: true,
      callDate: true,
      isSale: true,
      managerId: true,
      manager: { select: { name: true } },
      analysis: {
        select: {
          overallScore: true,
          summary: true,
          objections: true,
        },
      },
    },
  });
  // Playlist tartibida saqlash
  const byId = new Map(audios.map((a) => [a.id, a]));
  const items = playlist.audioIds
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((a) => {
      if (!a) return null;
      const objs = (a.analysis?.objections as Array<{ type: string; count: number }>) || [];
      const topObjection = objs.sort((x, y) => (y.count || 0) - (x.count || 0))[0]?.type || null;
      return {
        audioFileId: a.id,
        callDate: a.callDate?.toISOString() || null,
        managerId: a.managerId,
        managerName: a.manager?.name || null,
        phoneNumber: a.phoneNumber,
        duration: a.duration,
        score: a.analysis?.overallScore ?? null,
        summary: a.analysis?.summary?.slice(0, 200) || null,
        isSale: a.isSale || false,
        topObjection,
      };
    });

  success(res, {
    id,
    category: playlist.category,
    rationale: playlist.rationale,
    meta: playlist.meta,
    items,
  });
};

/**
 * POST /api/playlists/weekly/regenerate?weekStart=YYYY-MM-DD
 * Admin/ROP qayta generatsiya qiladi (debug yoki bugfix uchun).
 * Awards ham qaytadan yaratiladi (chunki ular bog'liq).
 */
export const regenerateWeeklyPlaylists = async (req: Request, res: Response) => {
  const companyId = req.companyId;
  if (!companyId) {
    error(res, "Kompaniya aniqlanmadi", 401);
    return;
  }
  // Faqat company auth (admin/ROP) — sotuvchilar regenerate qila olmaydi
  if (req.userRole !== "company") {
    error(res, "Bu amal uchun ruxsat yo'q", 403);
    return;
  }

  const weekStart = parseWeekStart(req.query.weekStart as string | undefined);

  try {
    const playlists = await generateWeeklyPlaylists(companyId, weekStart);
    const awards = await generateWeeklyAwards(companyId, weekStart);
    success(res, {
      weekStart: weekStart.toISOString().slice(0, 10),
      playlists,
      awardsCount: awards.length,
    });
  } catch (err) {
    console.error("[playlists] regenerate error:", err);
    error(res, "Qayta generatsiyada xato", 500);
  }
};

// ─── Helper ──────────────────────────────────────────────────────────────

function parseWeekStart(raw?: string): Date {
  if (raw) {
    // YYYY-MM-DD format kutiladi
    const parts = raw.split("-").map(Number);
    if (parts.length === 3 && parts.every((n) => !isNaN(n))) {
      const [y, m, d] = parts;
      // Toshkent dushanba 00:00 = UTC oldingi yakshanba 19:00. Sodda
      // hisoblanish uchun UTC midnight ishlatamiz (DATE column).
      const d0 = new Date(Date.UTC(y, m - 1, d));
      return alignToMonday(d0);
    }
  }
  return getWeekStart(new Date());
}

function alignToMonday(d: Date): Date {
  const dow = d.getUTCDay(); // 0 = yakshanba
  const daysSinceMonday = (dow + 6) % 7;
  const aligned = new Date(d);
  aligned.setUTCDate(aligned.getUTCDate() - daysSinceMonday);
  aligned.setUTCHours(0, 0, 0, 0);
  return aligned;
}

// Re-export for category type-check in tests
export type { WeeklyPlaylistCategory };
