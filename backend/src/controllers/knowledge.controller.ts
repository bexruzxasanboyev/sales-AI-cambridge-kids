/**
 * Knowledge base endpoints:
 *   GET    /api/knowledge/objections            — current objection library
 *   POST   /api/knowledge/objections/refresh    — force refresh (admin)
 *   GET    /api/knowledge/trackers              — smart trackers list
 *   POST   /api/knowledge/trackers              — create tracker
 *   DELETE /api/knowledge/trackers/:id          — delete tracker
 *
 *   EDIT-037 — Knowledge Base (Darsliklar):
 *   GET    /api/knowledge/articles              — articles list (filters: category, published)
 *   GET    /api/knowledge/articles/:id          — article detail (view count++)
 *   POST   /api/knowledge/articles              — create article (admin/ROP)
 *   PATCH  /api/knowledge/articles/:id          — update article (admin/ROP)
 *   DELETE /api/knowledge/articles/:id          — delete (admin/ROP)
 *   POST   /api/knowledge/articles/from-audit   — audit xulosasidan article yaratish
 */

import { Request, Response } from "express";
import { prisma } from "../utils/prisma";
import { success, error } from "../utils/response";
import { refreshObjectionLibrary } from "../services/objection-library";

const VALID_CATEGORIES = new Set(["moliya", "sud_kassi", "kurs", "umumiy", "audit_insight"]);

async function isRopOrAdminKB(req: Request): Promise<boolean> {
  if (req.userRole === "company") return true;
  if (!req.managerId) return false;
  const m = await prisma.manager.findUnique({
    where: { id: req.managerId },
    select: { role: true },
  });
  return m?.role === "rop" || m?.role === "admin";
}

export const getObjectionLibrary = async (req: Request, res: Response) => {
  const companyId = req.companyId;
  if (!companyId) {
    error(res, "Kompaniya aniqlanmadi", 401);
    return;
  }

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { objectionLibrary: true, objectionLibraryUpdatedAt: true },
  });

  success(res, {
    library: company?.objectionLibrary || null,
    updatedAt: company?.objectionLibraryUpdatedAt?.toISOString() || null,
  });
};

export const refreshObjectionLibraryHandler = async (req: Request, res: Response) => {
  const companyId = req.companyId;
  if (!companyId) {
    error(res, "Kompaniya aniqlanmadi", 401);
    return;
  }

  // Async — start in background, reply immediately
  refreshObjectionLibrary(companyId).catch((err) =>
    console.error("[ObjectionLib] manual refresh error:", err)
  );

  success(res, { message: "Library fon rejimida yangilanmoqda, 1-2 daqiqada tugaydi" });
};

// ─── Smart Trackers (B3-5) ───────────────────────────────────────────────

interface SmartTracker {
  id: string;
  name: string;
  description: string;           // natural language: "mijoz narx haqida shubha bildirganda"
  createdAt: string;
  hitCount?: number;             // qancha marta topilgan
}

export const getTrackers = async (req: Request, res: Response) => {
  const companyId = req.companyId;
  if (!companyId) {
    error(res, "Kompaniya aniqlanmadi", 401);
    return;
  }

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { smartTrackers: true },
  });

  const trackers = (company?.smartTrackers as SmartTracker[] | null) || [];
  success(res, { trackers });
};

export const createTracker = async (req: Request, res: Response) => {
  const companyId = req.companyId;
  if (!companyId) {
    error(res, "Kompaniya aniqlanmadi", 401);
    return;
  }

  const { name, description } = req.body as { name?: string; description?: string };
  if (!name || !description) {
    error(res, "name va description shart", 400);
    return;
  }

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { smartTrackers: true },
  });

  const existing = (company?.smartTrackers as SmartTracker[] | null) || [];
  const newTracker: SmartTracker = {
    id: `tr_${Date.now()}`,
    name: name.slice(0, 80),
    description: description.slice(0, 500),
    createdAt: new Date().toISOString(),
    hitCount: 0,
  };
  existing.push(newTracker);

  await prisma.company.update({
    where: { id: companyId },
    data: { smartTrackers: existing as any },
  });

  success(res, newTracker, 201);
};

export const deleteTracker = async (req: Request, res: Response) => {
  const companyId = req.companyId;
  if (!companyId) {
    error(res, "Kompaniya aniqlanmadi", 401);
    return;
  }

  const { id } = req.params;
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { smartTrackers: true },
  });

  const existing = (company?.smartTrackers as SmartTracker[] | null) || [];
  const filtered = existing.filter((t) => t.id !== id);

  await prisma.company.update({
    where: { id: companyId },
    data: { smartTrackers: filtered as any },
  });

  success(res, { deleted: existing.length - filtered.length });
};

// ─── Knowledge Base Articles (EDIT-037) ──────────────────────────────────

/**
 * GET /api/knowledge/articles
 * Query: ?category=moliya|sud_kassi|kurs|umumiy|audit_insight&published=1|0&q=...&limit=50
 *
 * Sotuvchi — faqat isPublished=true ko'radi.
 * Admin/ROP — hammasini.
 */
export const listArticles = async (req: Request, res: Response): Promise<void> => {
  const companyId = req.companyId;
  if (!companyId) { error(res, "Kompaniya aniqlanmadi", 401); return; }

  const allowAll = await isRopOrAdminKB(req);
  const category = (req.query.category as string) || undefined;
  const published = req.query.published as string | undefined;
  const q = ((req.query.q as string) || "").trim();
  const limit = Math.min(parseInt((req.query.limit as string) || "100", 10) || 100, 200);

  const where: any = { companyId };
  if (category && VALID_CATEGORIES.has(category)) where.category = category;

  if (!allowAll) {
    where.isPublished = true;
  } else if (published === "1") {
    where.isPublished = true;
  } else if (published === "0") {
    where.isPublished = false;
  }

  if (q) {
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { content: { contains: q, mode: "insensitive" } },
      { tags: { has: q } },
    ];
  }

  const articles = await prisma.knowledgeArticle.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      title: true,
      category: true,
      tags: true,
      isPublished: true,
      sourceAudioId: true,
      authorManagerId: true,
      viewCount: true,
      createdAt: true,
      updatedAt: true,
      author: { select: { id: true, name: true, role: true } },
    },
  });
  success(res, articles);
};

/**
 * GET /api/knowledge/articles/:id
 */
export const getArticle = async (req: Request, res: Response): Promise<void> => {
  const companyId = req.companyId;
  if (!companyId) { error(res, "Kompaniya aniqlanmadi", 401); return; }

  const allowAll = await isRopOrAdminKB(req);
  const article = await prisma.knowledgeArticle.findFirst({
    where: { id: req.params.id, companyId },
    include: { author: { select: { id: true, name: true, role: true } } },
  });
  if (!article) { error(res, "Maqola topilmadi", 404); return; }

  // Sotuvchi — faqat published ko'radi
  if (!allowAll && !article.isPublished) {
    error(res, "Maqola topilmadi", 404);
    return;
  }

  // viewCount oshirish (fire-and-forget)
  prisma.knowledgeArticle
    .update({ where: { id: article.id }, data: { viewCount: { increment: 1 } } })
    .catch(() => {});

  success(res, article);
};

/**
 * POST /api/knowledge/articles
 * Body: { title, category, content, tags?, isPublished?, sourceAudioId? }
 * Faqat admin/ROP.
 */
export const createArticle = async (req: Request, res: Response): Promise<void> => {
  const companyId = req.companyId;
  if (!companyId) { error(res, "Kompaniya aniqlanmadi", 401); return; }

  const allowAll = await isRopOrAdminKB(req);
  if (!allowAll) { error(res, "Faqat admin/ROP yarata oladi", 403); return; }

  const { title, category, content, tags, isPublished, sourceAudioId } = req.body as {
    title?: string;
    category?: string;
    content?: string;
    tags?: string[];
    isPublished?: boolean;
    sourceAudioId?: string;
  };

  if (!title || title.trim().length < 2) { error(res, "title kerak", 400); return; }
  if (!content || content.trim().length < 2) { error(res, "content kerak", 400); return; }
  const finalCategory = category && VALID_CATEGORIES.has(category) ? category : "umumiy";

  const cleanTags = Array.isArray(tags)
    ? tags.filter((t) => typeof t === "string" && t.trim().length > 0).map((t) => t.trim().slice(0, 40)).slice(0, 30)
    : [];

  const created = await prisma.knowledgeArticle.create({
    data: {
      companyId,
      title: title.trim().slice(0, 300),
      category: finalCategory,
      content: content.slice(0, 200000),
      tags: cleanTags,
      isPublished: isPublished !== false,
      sourceAudioId: sourceAudioId?.trim() || null,
      authorManagerId: req.managerId || null,
    },
    include: { author: { select: { id: true, name: true, role: true } } },
  });
  success(res, created, 201);
};

/**
 * PATCH /api/knowledge/articles/:id
 * Body: ixtiyoriy fieldlar
 */
export const updateArticle = async (req: Request, res: Response): Promise<void> => {
  const companyId = req.companyId;
  if (!companyId) { error(res, "Kompaniya aniqlanmadi", 401); return; }

  const allowAll = await isRopOrAdminKB(req);
  if (!allowAll) { error(res, "Faqat admin/ROP tahrir qila oladi", 403); return; }

  const found = await prisma.knowledgeArticle.findFirst({
    where: { id: req.params.id, companyId },
    select: { id: true },
  });
  if (!found) { error(res, "Maqola topilmadi", 404); return; }

  const { title, category, content, tags, isPublished } = req.body as {
    title?: string;
    category?: string;
    content?: string;
    tags?: string[];
    isPublished?: boolean;
  };

  const data: any = {};
  if (typeof title === "string" && title.trim().length >= 2) data.title = title.trim().slice(0, 300);
  if (typeof category === "string" && VALID_CATEGORIES.has(category)) data.category = category;
  if (typeof content === "string" && content.length >= 2) data.content = content.slice(0, 200000);
  if (Array.isArray(tags)) {
    data.tags = tags
      .filter((t) => typeof t === "string" && t.trim().length > 0)
      .map((t) => t.trim().slice(0, 40))
      .slice(0, 30);
  }
  if (typeof isPublished === "boolean") data.isPublished = isPublished;

  if (Object.keys(data).length === 0) { error(res, "Yangilash uchun ma'lumot yo'q", 400); return; }

  const updated = await prisma.knowledgeArticle.update({
    where: { id: req.params.id },
    data,
    include: { author: { select: { id: true, name: true, role: true } } },
  });
  success(res, updated);
};

/**
 * DELETE /api/knowledge/articles/:id
 */
export const deleteArticle = async (req: Request, res: Response): Promise<void> => {
  const companyId = req.companyId;
  if (!companyId) { error(res, "Kompaniya aniqlanmadi", 401); return; }

  const allowAll = await isRopOrAdminKB(req);
  if (!allowAll) { error(res, "Faqat admin/ROP o'chira oladi", 403); return; }

  const found = await prisma.knowledgeArticle.findFirst({
    where: { id: req.params.id, companyId },
    select: { id: true },
  });
  if (!found) { error(res, "Maqola topilmadi", 404); return; }

  await prisma.knowledgeArticle.delete({ where: { id: req.params.id } });
  success(res, { deleted: true });
};

/**
 * POST /api/knowledge/articles/from-audit
 * Audio audit xulosasidan Knowledge'ga maqola yaratish.
 *
 * Body: { audioId, title?, summary?, tags?, category? }
 * Agar `summary` berilmasa, AudioFile.analysis dan o'qiladi.
 */
export const createArticleFromAudit = async (req: Request, res: Response): Promise<void> => {
  const companyId = req.companyId;
  if (!companyId) { error(res, "Kompaniya aniqlanmadi", 401); return; }

  const allowAll = await isRopOrAdminKB(req);
  if (!allowAll) { error(res, "Faqat admin/ROP", 403); return; }

  const { audioId, title, summary, tags, category } = req.body as {
    audioId?: string;
    title?: string;
    summary?: string;
    tags?: string[];
    category?: string;
  };
  if (!audioId) { error(res, "audioId kerak", 400); return; }

  // Audio kompaniyaga tegishlimi tekshirish
  const audio = await prisma.audioFile.findFirst({
    where: { id: audioId, companyId },
    select: { id: true, fileName: true, callDate: true },
  });
  if (!audio) { error(res, "Audio topilmadi", 404); return; }

  // Tahlilni olamiz (agar mavjud bo'lsa)
  let derivedContent = summary?.trim() || "";
  if (!derivedContent) {
    const analysis = await prisma.analysis
      .findFirst({
        where: { audioFileId: audioId },
        select: {
          summary: true,
          overallScore: true,
          errors: true,
          winPoints: true,
          lossPoints: true,
          objections: true,
        },
        orderBy: { createdAt: "desc" },
      })
      .catch(() => null as any);

    const parts: string[] = [];
    if (analysis?.summary) parts.push(`### Xulosa\n${analysis.summary}`);
    if (typeof analysis?.overallScore === "number") parts.push(`**Umumiy ball:** ${analysis.overallScore}/100`);
    if (analysis?.winPoints) parts.push(`### Kuchli tomonlar\n${typeof analysis.winPoints === "string" ? analysis.winPoints : JSON.stringify(analysis.winPoints, null, 2)}`);
    if (analysis?.errors) parts.push(`### Xatolar\n${typeof analysis.errors === "string" ? analysis.errors : JSON.stringify(analysis.errors, null, 2)}`);
    if (analysis?.lossPoints) parts.push(`### Yo'qotish nuqtalari\n${typeof analysis.lossPoints === "string" ? analysis.lossPoints : JSON.stringify(analysis.lossPoints, null, 2)}`);
    if (analysis?.objections) parts.push(`### E'tirozlar\n${typeof analysis.objections === "string" ? analysis.objections : JSON.stringify(analysis.objections, null, 2)}`);
    derivedContent = parts.join("\n\n") || "_Tahlil ma'lumotlari mavjud emas_";
  }

  const cleanTags = Array.isArray(tags)
    ? tags.filter((t) => typeof t === "string" && t.trim().length > 0).map((t) => t.trim().slice(0, 40)).slice(0, 30)
    : ["audit"];

  const finalCategory = category && VALID_CATEGORIES.has(category) ? category : "audit_insight";

  const dateStr = audio.callDate ? new Date(audio.callDate).toLocaleDateString("uz-UZ") : "";
  const defaultTitle = title?.trim() || `Audit xulosasi — ${audio.fileName}${dateStr ? ` (${dateStr})` : ""}`;

  const created = await prisma.knowledgeArticle.create({
    data: {
      companyId,
      title: defaultTitle.slice(0, 300),
      category: finalCategory,
      content: derivedContent.slice(0, 200000),
      tags: cleanTags,
      isPublished: true,
      sourceAudioId: audioId,
      authorManagerId: req.managerId || null,
    },
    include: { author: { select: { id: true, name: true, role: true } } },
  });

  success(res, created, 201);
};
