import { Request, Response } from "express";
import { success, error } from "../utils/response";
import {
  searchConversations,
  searchAudioAdvanced,
} from "../services/conversation-search";

// Tashkent TZ (UTC+5) — dateFrom/dateTo oraliq local kun bo'yicha
const TZ = 5;
const tashkentStartOfDay = (y: number, m: number, d: number): Date =>
  new Date(Date.UTC(y, m - 1, d, -TZ, 0, 0));
const tashkentEndOfDay = (y: number, m: number, d: number): Date =>
  new Date(Date.UTC(y, m - 1, d, 23 - TZ, 59, 59, 999));

const parseLocalDate = (
  raw: string | undefined,
  endOfDay: boolean
): Date | undefined => {
  if (!raw) return undefined;
  const [y, m, d] = raw.split("-").map(Number);
  if (!y || !m || !d) return undefined;
  return endOfDay ? tashkentEndOfDay(y, m, d) : tashkentStartOfDay(y, m, d);
};

export const searchHandler = async (req: Request, res: Response) => {
  const companyId = req.companyId;
  if (!companyId) {
    error(res, "Kompaniya aniqlanmadi", 401);
    return;
  }

  const question = (
    (req.body?.question as string) ||
    (req.query.q as string) ||
    ""
  ).trim();
  if (!question || question.length < 3) {
    error(res, "Savol kiriting (kamida 3 harf)", 400);
    return;
  }

  const dateFromStr =
    (req.query.dateFrom as string) ||
    (req.body?.dateFrom as string) ||
    undefined;
  const dateToStr =
    (req.query.dateTo as string) || (req.body?.dateTo as string) || undefined;
  const daysWindow = Math.max(
    1,
    Math.min(365, parseInt((req.query.days as string) || "") || 0)
  );
  const limit = Math.max(
    5,
    Math.min(50, parseInt((req.query.limit as string) || "") || 20)
  );

  const dateFrom = parseLocalDate(dateFromStr, false);
  const dateTo = parseLocalDate(dateToStr, true);

  const result = await searchConversations(companyId, question, {
    dateFrom,
    dateTo,
    daysWindow: daysWindow > 0 ? daysWindow : 30,
    limit,
  });
  success(res, result);
};

/**
 * EDIT-029 / EDIT-030 / EDIT-044 — Audio Search endpoint.
 *
 * GET /api/search/audio
 * Query params:
 *   q          — kalit so'z (matn). Agar telefonga o'xshasa, auto-detect.
 *   phone      — telefon raqami (formatlarga sezgir emas, oxirgi 9 raqam)
 *   managerId  — sotuvchi bo'yicha filter
 *   from       — boshlanish sanasi (YYYY-MM-DD, Tashkent local)
 *   to         — tugash sanasi (YYYY-MM-DD, Tashkent local)
 *   limit      — sahifa hajmi (default 20, max 100)
 *   offset     — pagination
 *   minScore   — EDIT-044: faqat `Analysis.overallScore >= minScore` audiolari
 *                ("avliyo qidiruv" — eng yaxshi audiolarni filterlash uchun)
 *   sort       — EDIT-044: "score-desc" (eng yuqori score birinchi) yoki yo'q (sana)
 */
export const audioSearchHandler = async (req: Request, res: Response) => {
  const companyId = req.companyId;
  if (!companyId) {
    error(res, "Kompaniya aniqlanmadi", 401);
    return;
  }

  const text = ((req.query.q as string) || "").trim();
  const phone = ((req.query.phone as string) || "").trim();
  const managerId = ((req.query.managerId as string) || "").trim() || undefined;
  // EDIT-044 — minScore (0-100 oraliq, ixtiyoriy)
  const minScoreRaw = parseInt((req.query.minScore as string) || "", 10);
  const minScore =
    !Number.isNaN(minScoreRaw) && minScoreRaw >= 0 && minScoreRaw <= 100
      ? minScoreRaw
      : undefined;
  // EDIT-044 — sort tartibi (default callDate desc; "score-desc" — eng yuqori score)
  const sort = ((req.query.sort as string) || "").trim().toLowerCase() === "score-desc"
    ? "score-desc"
    : undefined;

  // q va phone ikkalasi bo'sh — minScore bo'lsa "eng yaxshi audiolar" rejimi
  // (faqat filter bilan); bo'lmasa bo'sh natija.
  if (!text && !phone && minScore === undefined) {
    success(res, {
      total: 0,
      offset: 0,
      limit: 20,
      results: [],
      query: {
        text: null,
        phone: null,
        phoneNormalized: null,
        managerId: managerId || null,
        dateFrom: null,
        dateTo: null,
      },
    });
    return;
  }

  const fromStr = ((req.query.from as string) || (req.query.dateFrom as string) || "").trim();
  const toStr = ((req.query.to as string) || (req.query.dateTo as string) || "").trim();
  const dateFrom = parseLocalDate(fromStr || undefined, false);
  const dateTo = parseLocalDate(toStr || undefined, true);

  const limit = Math.max(
    1,
    Math.min(100, parseInt((req.query.limit as string) || "") || 20)
  );
  const offset = Math.max(0, parseInt((req.query.offset as string) || "") || 0);

  const result = await searchAudioAdvanced(companyId, {
    text: text || undefined,
    phone: phone || undefined,
    managerId,
    dateFrom,
    dateTo,
    offset,
    limit,
    minScore,
    sort,
  });
  success(res, result);
};
