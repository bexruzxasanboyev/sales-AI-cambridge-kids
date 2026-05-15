/**
 * EDIT-035 — Training mode (Test sotuvchi).
 *
 * "Yangi menejerni ishga olishdan oldin trening qiluvchi rejim". Real mijoz yo'q,
 * sotuvchi virtual ssenariy bo'yicha audio yuklab audit qiladi.
 *
 * Endpoints:
 *   GET    /api/training/sessions               — barcha session'lar (admin/ROP — hammasi, sotuvchi — o'zi)
 *   GET    /api/training/sessions/:id           — bitta session detali
 *   POST   /api/training/sessions               — yangi session yaratish
 *   PATCH  /api/training/sessions/:id           — natija (feedback/score/audioId) yangilash
 *   POST   /api/training/sessions/:id/complete  — yakunlash (status="completed")
 *   DELETE /api/training/sessions/:id           — o'chirish (admin)
 *
 * Trening — `Analysis` modulidan ham foydalanishi mumkin: sotuvchi audio yuklasa,
 * uning id'si shu yerga `audioId` bilan bog'lanadi, audit xulosasi `feedback` ga ko'chiriladi.
 */

import { Request, Response } from "express";
import { prisma } from "../utils/prisma";
import { success, error } from "../utils/response";

const VALID_STATUSES = new Set(["in_progress", "completed", "abandoned"]);

function canSeeAll(req: Request): boolean {
  return req.userRole === "company"; // boss (company admin) hammasini ko'radi
}

async function isRopOrAdmin(req: Request): Promise<boolean> {
  if (canSeeAll(req)) return true;
  if (!req.managerId) return false;
  const m = await prisma.manager.findUnique({
    where: { id: req.managerId },
    select: { role: true },
  });
  return m?.role === "rop" || m?.role === "admin";
}

/**
 * GET /api/training/sessions
 * Query: ?managerId=...&status=...&limit=50
 */
export async function listSessions(req: Request, res: Response): Promise<void> {
  const companyId = req.companyId;
  if (!companyId) { error(res, "Kompaniya aniqlanmadi", 401); return; }

  const allowAll = await isRopOrAdmin(req);
  const queryManagerId = (req.query.managerId as string) || undefined;
  const queryStatus = (req.query.status as string) || undefined;
  const limit = Math.min(parseInt((req.query.limit as string) || "50", 10) || 50, 200);

  const where: any = { companyId };
  if (queryStatus && VALID_STATUSES.has(queryStatus)) where.status = queryStatus;

  if (queryManagerId) {
    where.managerId = queryManagerId;
  } else if (!allowAll) {
    // oddiy sotuvchi — faqat o'zinikini ko'radi
    where.managerId = req.managerId || "___none___";
  }

  const sessions = await prisma.trainingSession.findMany({
    where,
    orderBy: { startedAt: "desc" },
    take: limit,
    include: {
      manager: { select: { id: true, name: true, role: true } },
    },
  });
  success(res, sessions);
}

/**
 * GET /api/training/sessions/:id
 */
export async function getSession(req: Request, res: Response): Promise<void> {
  const companyId = req.companyId;
  if (!companyId) { error(res, "Kompaniya aniqlanmadi", 401); return; }

  const session = await prisma.trainingSession.findFirst({
    where: { id: req.params.id, companyId },
    include: {
      manager: { select: { id: true, name: true, role: true } },
    },
  });
  if (!session) { error(res, "Training session topilmadi", 404); return; }

  // Sotuvchi — faqat o'zinikini ko'rishi mumkin
  const allowAll = await isRopOrAdmin(req);
  if (!allowAll && session.managerId !== req.managerId) {
    error(res, "Ruxsat yo'q", 403);
    return;
  }

  success(res, session);
}

/**
 * POST /api/training/sessions
 * Body: { managerId?, scenarioName, scenarioCode?, audioId?, brief?, status? }
 *
 * Admin/ROP: boshqa menejer uchun yarata oladi (managerId kerak).
 * Sotuvchi: o'ziga session yaratadi (managerId — req.managerId).
 */
export async function createSession(req: Request, res: Response): Promise<void> {
  const companyId = req.companyId;
  if (!companyId) { error(res, "Kompaniya aniqlanmadi", 401); return; }

  const { managerId: bodyManagerId, scenarioName, scenarioCode, audioId, brief, status } =
    req.body as {
      managerId?: string;
      scenarioName?: string;
      scenarioCode?: string;
      audioId?: string;
      brief?: string;
      status?: string;
    };

  if (!scenarioName || scenarioName.trim().length < 2) {
    error(res, "scenarioName kerak", 400);
    return;
  }

  const allowAll = await isRopOrAdmin(req);
  const managerId = bodyManagerId || req.managerId;
  if (!managerId) { error(res, "managerId kerak", 400); return; }

  // Sotuvchi faqat o'zi uchun yarata oladi
  if (!allowAll && managerId !== req.managerId) {
    error(res, "Faqat o'zingizga training session yarata olasiz", 403);
    return;
  }

  // Manager kompaniyada bormi?
  const manager = await prisma.manager.findFirst({
    where: { id: managerId, companyId },
    select: { id: true },
  });
  if (!manager) { error(res, "Menejer topilmadi", 404); return; }

  const created = await prisma.trainingSession.create({
    data: {
      managerId,
      companyId,
      scenarioName: scenarioName.trim().slice(0, 200),
      scenarioCode: scenarioCode?.trim().slice(0, 60) || null,
      audioId: audioId?.trim() || null,
      brief: brief?.trim() || null,
      status: status && VALID_STATUSES.has(status) ? status : "in_progress",
    },
    include: {
      manager: { select: { id: true, name: true, role: true } },
    },
  });
  success(res, created, 201);
}

/**
 * PATCH /api/training/sessions/:id
 * Body: { feedback?, score?, audioId?, brief?, scenarioName?, status? }
 */
export async function updateSession(req: Request, res: Response): Promise<void> {
  const companyId = req.companyId;
  if (!companyId) { error(res, "Kompaniya aniqlanmadi", 401); return; }

  const session = await prisma.trainingSession.findFirst({
    where: { id: req.params.id, companyId },
    select: { id: true, managerId: true, status: true },
  });
  if (!session) { error(res, "Training session topilmadi", 404); return; }

  const allowAll = await isRopOrAdmin(req);
  if (!allowAll && session.managerId !== req.managerId) {
    error(res, "Ruxsat yo'q", 403);
    return;
  }

  const { feedback, score, audioId, brief, scenarioName, status } = req.body as {
    feedback?: string;
    score?: number;
    audioId?: string;
    brief?: string;
    scenarioName?: string;
    status?: string;
  };

  const data: any = {};
  if (typeof feedback === "string") data.feedback = feedback.slice(0, 20000);
  if (typeof score === "number" && !Number.isNaN(score)) {
    data.score = Math.max(0, Math.min(100, score));
  }
  if (typeof audioId === "string") data.audioId = audioId.trim() || null;
  if (typeof brief === "string") data.brief = brief.slice(0, 4000);
  if (typeof scenarioName === "string" && scenarioName.trim().length >= 2) {
    data.scenarioName = scenarioName.trim().slice(0, 200);
  }
  if (status && VALID_STATUSES.has(status)) {
    data.status = status;
    if (status === "completed" || status === "abandoned") {
      data.completedAt = new Date();
    }
  }

  if (Object.keys(data).length === 0) {
    error(res, "Yangilash uchun ma'lumot yo'q", 400);
    return;
  }

  const updated = await prisma.trainingSession.update({
    where: { id: req.params.id },
    data,
    include: {
      manager: { select: { id: true, name: true, role: true } },
    },
  });
  success(res, updated);
}

/**
 * POST /api/training/sessions/:id/complete
 * Yakunlash (status=completed, completedAt=now). Ixtiyoriy body: { feedback?, score? }
 */
export async function completeSession(req: Request, res: Response): Promise<void> {
  const companyId = req.companyId;
  if (!companyId) { error(res, "Kompaniya aniqlanmadi", 401); return; }

  const session = await prisma.trainingSession.findFirst({
    where: { id: req.params.id, companyId },
    select: { id: true, managerId: true, status: true },
  });
  if (!session) { error(res, "Training session topilmadi", 404); return; }

  const allowAll = await isRopOrAdmin(req);
  if (!allowAll && session.managerId !== req.managerId) {
    error(res, "Ruxsat yo'q", 403);
    return;
  }

  const { feedback, score } = req.body as { feedback?: string; score?: number };
  const data: any = { status: "completed", completedAt: new Date() };
  if (typeof feedback === "string") data.feedback = feedback.slice(0, 20000);
  if (typeof score === "number" && !Number.isNaN(score)) {
    data.score = Math.max(0, Math.min(100, score));
  }

  const updated = await prisma.trainingSession.update({
    where: { id: req.params.id },
    data,
    include: {
      manager: { select: { id: true, name: true, role: true } },
    },
  });
  success(res, updated);
}

/**
 * DELETE /api/training/sessions/:id  (faqat admin/ROP)
 */
export async function deleteSession(req: Request, res: Response): Promise<void> {
  const companyId = req.companyId;
  if (!companyId) { error(res, "Kompaniya aniqlanmadi", 401); return; }

  const allowAll = await isRopOrAdmin(req);
  if (!allowAll) { error(res, "Faqat admin/ROP o'chira oladi", 403); return; }

  const found = await prisma.trainingSession.findFirst({
    where: { id: req.params.id, companyId },
    select: { id: true },
  });
  if (!found) { error(res, "Training session topilmadi", 404); return; }

  await prisma.trainingSession.delete({ where: { id: req.params.id } });
  success(res, { deleted: true });
}

/**
 * GET /api/training/stats
 * Sotuvchilar bo'yicha qisqa stat (admin/ROP uchun): kim qancha training qilgan, o'rtacha ball.
 */
export async function trainingStats(req: Request, res: Response): Promise<void> {
  const companyId = req.companyId;
  if (!companyId) { error(res, "Kompaniya aniqlanmadi", 401); return; }

  const allowAll = await isRopOrAdmin(req);
  if (!allowAll) { error(res, "Faqat admin/ROP", 403); return; }

  // Group by manager
  const sessions = await prisma.trainingSession.findMany({
    where: { companyId },
    select: {
      managerId: true,
      score: true,
      status: true,
      manager: { select: { id: true, name: true, role: true } },
    },
  });

  const grouped = new Map<string, {
    managerId: string;
    managerName: string;
    role: string;
    total: number;
    completed: number;
    avgScore: number | null;
  }>();
  for (const s of sessions) {
    const key = s.managerId;
    if (!grouped.has(key)) {
      grouped.set(key, {
        managerId: key,
        managerName: s.manager.name,
        role: s.manager.role,
        total: 0,
        completed: 0,
        avgScore: null,
      });
    }
    const g = grouped.get(key)!;
    g.total += 1;
    if (s.status === "completed") g.completed += 1;
  }

  // Avg score (faqat completed va score bor bo'lganlarga)
  const scoresByManager = new Map<string, number[]>();
  for (const s of sessions) {
    if (s.status === "completed" && typeof s.score === "number") {
      const arr = scoresByManager.get(s.managerId) || [];
      arr.push(s.score);
      scoresByManager.set(s.managerId, arr);
    }
  }
  for (const [mid, scores] of scoresByManager.entries()) {
    const g = grouped.get(mid);
    if (g && scores.length > 0) {
      g.avgScore = Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10;
    }
  }

  const out = Array.from(grouped.values()).sort((a, b) => b.total - a.total);
  success(res, out);
}
