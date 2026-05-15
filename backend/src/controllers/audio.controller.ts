import { Request, Response } from "express";
import axios from "axios";
import { prisma } from "../utils/prisma";
import { success, error } from "../utils/response";
import { uploadFile, deleteFile, getKeyFromUrl, getFileBuffer } from "../services/storage";
import { runBatchBackfill } from "../services/batch-backfill";
import { chatAboutCall } from "../services/call-analyzer";
import { runBackfill, stopBackfill } from "../services/scheduler";

export const getProgress = async (req: Request, res: Response): Promise<void> => {
  try {
    // Faqat aktiv menejerlar + CRM synced fayllar (backfill bilan bir xil filtr)
    const activeManagers = await prisma.manager.findMany({
      where: { companyId: req.companyId, isActive: true },
      select: { id: true },
    });
    const activeIds = activeManagers.map((m) => m.id);

    const counts = await prisma.audioFile.groupBy({
      by: ["status"],
      where: {
        companyId: req.companyId,
        managerId: { in: activeIds },
        crmLeadId: { not: null },
      },
      _count: true,
    });

    const result: Record<string, number> = { total: 0, done: 0, pending: 0, processing: 0, error: 0, no_conversation: 0 };
    for (const c of counts) {
      result[c.status] = c._count;
      result.total += c._count;
    }

    const analyzable = result.done + result.pending + result.processing + result.error;
    const analyzed = result.done;
    const percent = analyzable > 0 ? Math.round((analyzed / analyzable) * 100) : 100;

    success(res, { ...result, analyzed, percent });
  } catch (err) {
    console.error("Progress error:", err);
    error(res, "Progress olishda xatolik");
  }
};

export const upload_audio = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.file) {
      error(res, "Audio fayl yuklanmadi", 400);
      return;
    }

    const { managerId, phoneNumber, category } = req.body;

    // S3 ga yuklash
    const { url, key } = await uploadFile(
      req.file.buffer,
      req.companyId!,
      req.file.mimetype,
      req.file.originalname.split(".").pop() || "mp3"
    );

    // AudioFile yaratish
    const audioFile = await prisma.audioFile.create({
      data: {
        fileName: req.file.originalname,
        fileUrl: url,
        managerId: managerId || null,
        companyId: req.companyId!,
        phoneNumber: phoneNumber || null,
        category: category || "sotuv",
        status: "pending",
      },
    });

    // Auto-process qilinmaydi — foydalanuvchi tanlaydi yoki scheduler ishlatadi
    success(res, audioFile, 201);
  } catch (err) {
    console.error("Upload audio error:", err);
    error(res, "Audio yuklashda xatolik");
  }
};

export const getAll = async (req: Request, res: Response): Promise<void> => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const skip = (page - 1) * limit;
    const { managerId, category, status, period, search, showNoConversation } = req.query;

    // Faqat faol menejerlar
    const activeManagers = await prisma.manager.findMany({
      where: { companyId: req.companyId, isActive: true },
      select: { id: true },
    });

    const where: Record<string, unknown> = {
      companyId: req.companyId,
      managerId: { in: activeManagers.map((m) => m.id) },
    };

    // Manager faqat o'z audiosini ko'radi
    if (req.userRole === "manager" && req.managerId) {
      const mgr = await prisma.manager.findUnique({ where: { id: req.managerId }, select: { canViewAll: true } });
      if (!mgr?.canViewAll) {
        where.managerId = req.managerId;
      }
    }

    if (managerId) where.managerId = managerId;
    // category filter: "sotuv" = 1-qo'ng'iroq (leadId/telefon bo'yicha birinchi), "qayta" = takroriy
    // leadId yoki telefon raqam bo'yicha — AI tahlilidan ishonchliroq
    let leadIdFilter: { first?: boolean; repeat?: boolean } = {};
    if (category === "sotuv" || category === "1-qo'ng'iroq") {
      leadIdFilter = { first: true };
    } else if (category === "qayta") {
      leadIdFilter = { repeat: true };
    } else if (category) {
      where.category = category;
    }
    if (status === "done") {
      // Tugagan: status=done VA tahlil bor VA score>0
      where.status = "done";
      where.analysis = { overallScore: { gt: 0 } };
    } else if (status === "incomplete") {
      // Tugamagan: status biron joyda VA (tahlil yo'q YOKI score=0)
      where.status = { in: ["done", "pending", "processing", "error"] };
      where.OR = [
        { analysis: null },
        { analysis: { overallScore: { lte: 0 } } },
      ];
    } else if (status) {
      where.status = status;
    } else if (showNoConversation !== "true") {
      where.status = { notIn: ["no_conversation", "disconnected", "transferred", "too_short", "no_audio"] };
    }

    if (period && period !== "all") {
      const now = new Date();
      const dateFromParam = req.query.dateFrom as string | undefined;
      const dateToParam = req.query.dateTo as string | undefined;

      if (period === "custom") {
        const range: Record<string, Date> = {};
        if (dateFromParam) range.gte = new Date(dateFromParam);
        if (dateToParam) {
          const end = new Date(dateToParam);
          end.setHours(23, 59, 59, 999);
          range.lte = end;
        }
        if (Object.keys(range).length > 0) where.createdAt = range;
      } else {
        const start = new Date();
        switch (period) {
          case "today":
            start.setHours(0, 0, 0, 0);
            where.createdAt = { gte: start };
            break;
          case "yesterday": {
            start.setDate(now.getDate() - 1);
            start.setHours(0, 0, 0, 0);
            const end = new Date();
            end.setHours(0, 0, 0, 0);
            where.createdAt = { gte: start, lt: end };
            break;
          }
          case "week": {
            const day = start.getDay();
            const diff = day === 0 ? 6 : day - 1;
            start.setDate(start.getDate() - diff);
            start.setHours(0, 0, 0, 0);
            where.createdAt = { gte: start };
            break;
          }
          case "month":
            start.setMonth(now.getMonth() - 1);
            where.createdAt = { gte: start };
            break;
          case "quarter":
            start.setMonth(now.getMonth() - 3);
            where.createdAt = { gte: start };
            break;
          case "year":
            where.createdAt = { gte: new Date(now.getFullYear(), 0, 1) };
            break;
        }
      }
    }

    const pipeline = req.query.pipeline as string;
    if (pipeline) where.pipelineName = pipeline;

    const isSale = req.query.isSale as string;
    if (isSale === "true") where.isSale = true;
    if (isSale === "false") where.isSale = false;

    if (search) {
      where.OR = [
        { fileName: { contains: search as string, mode: "insensitive" } },
        { phoneNumber: { contains: search as string } },
        { manager: { name: { contains: search as string, mode: "insensitive" } } },
      ];
    }

    // leadId yoki telefon bo'yicha 1-qo'ng'iroq / qayta filter
    if (leadIdFilter.first || leadIdFilter.repeat) {
      const candidates = await prisma.audioFile.findMany({
        where,
        select: { id: true, leadId: true, phoneNumber: true, createdAt: true },
      });
      const keyFor = (a: { leadId: number | null; phoneNumber: string | null }): string | null => {
        if (a.leadId != null) return `L:${a.leadId}`;
        if (a.phoneNumber) return `P:${a.phoneNumber}`;
        return null;
      };
      const firstPerKey = new Map<string, { id: string; at: Date }>();
      const keyedAudios: { id: string; key: string }[] = [];
      for (const a of candidates) {
        const k = keyFor(a);
        if (!k) continue;
        keyedAudios.push({ id: a.id, key: k });
        const prev = firstPerKey.get(k);
        if (!prev || a.createdAt < prev.at) firstPerKey.set(k, { id: a.id, at: a.createdAt });
      }
      const firstIds = new Set<string>();
      for (const v of firstPerKey.values()) firstIds.add(v.id);
      if (leadIdFilter.first) {
        where.id = { in: Array.from(firstIds) };
      } else {
        const repeatIds = keyedAudios.filter((a) => !firstIds.has(a.id)).map((a) => a.id);
        where.id = { in: repeatIds };
      }
    }

    const [audioFiles, total] = await Promise.all([
      prisma.audioFile.findMany({
        where,
        include: {
          manager: { select: { id: true, name: true } },
          analysis: { select: { overallScore: true, leadQuality: true, leadScore: true, errors: true, criteria: true, judgeSkipped: true, judgeReason: true, judgeOverridden: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.audioFile.count({ where }),
    ]);

    success(res, {
      data: audioFiles,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    console.error("Get audio files error:", err);
    error(res, "Audio fayllarni olishda xatolik");
  }
};

// EDIT-031 — Profil-menejer bog'lash bug yechimi
// AudioFile.manager = qaysi menejer audio yozgan (qo'ng'iroqni qilgan).
// Lekin AmoCRM/Bitrix'da lid mas'ulligi vaqt o'tib boshqasiga o'tishi mumkin
// (lid qayta tayinlandi). Shu sababli "kim qo'ng'iroq qilgan" va "lid hozir kimga
// mas'ul" — ikki alohida tushuncha. UI'da ikkalasi ham ko'rsatilsin.
async function resolveLeadResponsibleManager(
  companyId: string,
  audioFile: { leadId: number | null; saleResponsibleManagerId: string | null }
): Promise<{ id: string; name: string; photoUrl: string | null; customPhotoUrl: string | null } | null> {
  // 1-prioritet: AudioFile.saleResponsibleManagerId (CRM sync paytidagi lid mas'ul).
  if (audioFile.saleResponsibleManagerId) {
    const m = await prisma.manager.findFirst({
      where: { id: audioFile.saleResponsibleManagerId, companyId },
      select: { id: true, name: true, photoUrl: true, customPhotoUrl: true },
    });
    if (m) return m;
  }
  // 2-prioritet: SalesLead.responsibleManagerId (eng yangi CRM sync — lid o'tib ketgan bo'lishi mumkin).
  if (audioFile.leadId) {
    const sl = await prisma.salesLead.findFirst({
      where: { companyId, leadId: audioFile.leadId },
      select: { responsibleManagerId: true },
    });
    if (sl?.responsibleManagerId) {
      const m = await prisma.manager.findFirst({
        where: { id: sl.responsibleManagerId, companyId },
        select: { id: true, name: true, photoUrl: true, customPhotoUrl: true },
      });
      if (m) return m;
    }
    // 3-prioritet: Lead.responsibleManagerId (Bitrix sync).
    const ld = await prisma.lead.findFirst({
      where: { companyId, bitrixLeadId: audioFile.leadId },
      select: { responsibleManagerId: true },
    });
    if (ld?.responsibleManagerId) {
      const m = await prisma.manager.findFirst({
        where: { id: ld.responsibleManagerId, companyId },
        select: { id: true, name: true, photoUrl: true, customPhotoUrl: true },
      });
      if (m) return m;
    }
  }
  return null;
}

export const getOne = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const audioFile = await prisma.audioFile.findFirst({
      where: { id, companyId: req.companyId },
      include: {
        manager: true,
        analysis: true,
      },
    });

    if (!audioFile) {
      error(res, "Audio fayl topilmadi", 404);
      return;
    }

    // EDIT-031 — Lid mas'ul menejerni alohida ko'rsatish.
    // Agar qo'ng'iroq egasi (audio.manager) va lid mas'uli farq qilsa, UI'da diqqat tortiladi.
    const leadResponsibleManager = await resolveLeadResponsibleManager(req.companyId!, {
      leadId: audioFile.leadId,
      saleResponsibleManagerId: audioFile.saleResponsibleManagerId,
    });

    success(res, {
      ...audioFile,
      leadResponsibleManager:
        leadResponsibleManager && leadResponsibleManager.id !== audioFile.managerId
          ? leadResponsibleManager
          : null,
    });
  } catch (err) {
    console.error("Get audio file error:", err);
    error(res, "Audio faylni olishda xatolik");
  }
};

export const getTranscription = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const audioFile = await prisma.audioFile.findFirst({
      where: { id, companyId: req.companyId },
      select: { transcription: true, fileName: true },
    });

    if (!audioFile) {
      error(res, "Audio fayl topilmadi", 404);
      return;
    }

    success(res, {
      transcription: audioFile.transcription,
      fileName: audioFile.fileName,
    });
  } catch (err) {
    console.error("Get transcription error:", err);
    error(res, "Transkripsiyani olishda xatolik");
  }
};

export const updateTranscription = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { transcription } = req.body;

    if (!transcription) {
      error(res, "Transkripsiya matni kerak", 400);
      return;
    }

    const audioFile = await prisma.audioFile.findFirst({
      where: { id, companyId: req.companyId },
    });

    if (!audioFile) {
      error(res, "Audio fayl topilmadi", 404);
      return;
    }

    await prisma.audioFile.update({
      where: { id },
      data: { transcription },
    });

    success(res, { message: "Transkripsiya yangilandi" });
  } catch (err) {
    console.error("Update transcription error:", err);
    error(res, "Transkripsiyani yangilashda xatolik");
  }
};

export const remove = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const audioFile = await prisma.audioFile.findFirst({
      where: { id, companyId: req.companyId },
    });

    if (!audioFile) {
      error(res, "Audio fayl topilmadi", 404);
      return;
    }

    // S3 dan o'chirish
    try {
      const key = getKeyFromUrl(audioFile.fileUrl);
      await deleteFile(key);
    } catch (s3Err) {
      console.error("S3 delete error:", s3Err);
    }

    // Analysis o'chirish
    await prisma.analysis.deleteMany({ where: { audioFileId: id } });
    // AudioFile o'chirish
    await prisma.audioFile.delete({ where: { id } });

    success(res, { message: "Audio fayl o'chirildi" });
  } catch (err) {
    console.error("Delete audio file error:", err);
    error(res, "Audio faylni o'chirishda xatolik");
  }
};

export const chat = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { message, chatHistory } = req.body;

    if (!message) {
      error(res, "Xabar kiritilishi shart", 400);
      return;
    }

    const audioFile = await prisma.audioFile.findFirst({
      where: { id, companyId: req.companyId },
      include: {
        analysis: true,
        manager: { select: { name: true } },
        company: { select: { courseInfo: true, topPerformerPlaybook: true } },
      },
    });

    if (!audioFile) {
      error(res, "Audio fayl topilmadi", 404);
      return;
    }

    const response = await chatAboutCall(
      {
        transcription: audioFile.transcription || "",
        analysis: audioFile.analysis as any,
        managerName: audioFile.manager?.name,
        clientPhone: audioFile.phoneNumber || undefined,
        callDate: audioFile.callDate?.toISOString() || audioFile.createdAt.toISOString(),
        isSale: audioFile.isSale || false,
        category: audioFile.category || "sotuv",
        courseInfo: audioFile.company.courseInfo || undefined,
        topPerformerPlaybook: audioFile.company.topPerformerPlaybook as any,
      },
      chatHistory || [],
      message
    );

    success(res, { response });
  } catch (err) {
    console.error("Chat error:", err);
    error(res, "AI chat xatolik yuz berdi");
  }
};

// Global tahlil lock — bir vaqtda faqat bitta tahlil
const analysisLock = new Set<string>();

export const analyzeOne = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const audioFile = await prisma.audioFile.findFirst({
      where: { id, companyId: req.companyId },
    });

    if (!audioFile) {
      error(res, "Audio fayl topilmadi", 404);
      return;
    }

    // Manager faqat o'z audiosini tahlil qila oladi
    if (req.userRole === "manager" && req.managerId && audioFile.managerId !== req.managerId) {
      error(res, "Siz faqat o'z audiolaringizni tahlil qila olasiz", 403);
      return;
    }

    if (audioFile.status === "processing") {
      error(res, "Audio allaqachon tahlil qilinmoqda", 400);
      return;
    }

    if (audioFile.status === "done") {
      error(res, "Audio allaqachon tahlil qilingan", 400);
      return;
    }

    // Bir vaqtda tahlil oldini olish
    if (analysisLock.has(audioFile.id)) {
      error(res, "Bu audio hozir tahlil qilinmoqda, kuting", 409);
      return;
    }

    // Vertex AI batch'ga yuborish: audio'ni status="pending" + transcription=null
    // holatiga qo'yamiz, batchSchedulerAgent (har soat) yoki kunlik 20:00 cron
    // pick qiladi. Bitta klikga butun batch trigger qilmaymiz — Yandex STT'ni
    // qayta qaytadan bog'lab tashlaydi (eski audiolar bilan).
    analysisLock.add(audioFile.id);
    await prisma.audioFile.update({
      where: { id: audioFile.id },
      data: { status: "pending", transcription: null },
    });
    analysisLock.delete(audioFile.id);

    success(res, {
      message: "Tahlil navbatga qo'yildi — keyingi batch yugurishida tayyor bo'ladi (max 1 soat)",
      id: audioFile.id,
    });
  } catch (err) {
    console.error("Analyze one error:", err);
    error(res, "Tahlil qilishda xatolik");
  }
};

export const analyzeBulk = async (req: Request, res: Response): Promise<void> => {
  try {
    // Faqat admin (company login) bulk tahlil qila oladi
    if (req.userRole !== "company") {
      error(res, "Faqat admin bulk tahlil qila oladi", 403);
      return;
    }

    const { ids } = req.body as { ids: string[] };

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      error(res, "Audio fayl ID lari kerak", 400);
      return;
    }

    const audioFiles = await prisma.audioFile.findMany({
      where: {
        id: { in: ids },
        companyId: req.companyId,
        status: { in: ["pending", "error"] },
      },
    });

    if (audioFiles.length === 0) {
      error(res, "Tahlil qilinadigan audio fayllar topilmadi", 400);
      return;
    }

    // Allaqachon tahlilda bo'lganlarni filter
    const toProcess = audioFiles.filter((f) => !analysisLock.has(f.id));
    if (toProcess.length === 0) {
      error(res, "Barcha audiolar hozir tahlil qilinmoqda", 409);
      return;
    }

    // Lock + status pending: batch keyingi yugurishda pick qiladi
    for (const f of toProcess) analysisLock.add(f.id);
    await prisma.audioFile.updateMany({
      where: { id: { in: toProcess.map((f) => f.id) } },
      data: { status: "pending", transcription: null },
    });
    setImmediate(() => {
      runBatchBackfill(req.companyId!)
        .catch((err) => console.error("[analyzeBulk] batch error:", (err as Error).message?.substring(0, 200)))
        .finally(() => {
          for (const f of toProcess) analysisLock.delete(f.id);
        });
    });

    success(res, {
      message: `${audioFiles.length} ta audio batch'ga qo'shildi (15-30 daq ichida tayyor bo'ladi)`,
      count: audioFiles.length,
      ids: audioFiles.map((f) => f.id),
    });
  } catch (err) {
    console.error("Bulk analyze error:", err);
    error(res, "Bulk tahlil qilishda xatolik");
  }
};

export const backfill = async (req: Request, res: Response): Promise<void> => {
  try {
    if (req.userRole !== "company") {
      error(res, "Faqat admin backfill qila oladi", 403);
      return;
    }
    runBackfill(req.companyId!).catch((err) => console.error("Backfill error:", err));
    success(res, { message: "Tahlil boshlandi" });
  } catch (err) {
    console.error("Backfill error:", err);
    error(res, "Backfill xatolik yuz berdi");
  }
};

// Batch pipeline: Yandex STT + Gemini Flash diarization batch + Gemini Pro analysis batch
export const batchStart = async (req: Request, res: Response): Promise<void> => {
  try {
    // ?limit=10 — faqat eng davomli N ta auditorni tahlil qiladi
    const limitRaw = req.query.limit as string | undefined;
    const limit = limitRaw ? Math.max(1, parseInt(limitRaw, 10)) : undefined;
    const { runBatchBackfill } = await import("../services/batch-backfill");
    runBatchBackfill(req.companyId!, limit ? { limit } : {}).catch((err) =>
      console.error("Batch error:", err)
    );
    success(res, {
      message: limit
        ? `Batch tahlil boshlandi (${limit} ta audio)`
        : "Batch tahlil boshlandi",
    });
  } catch (err) {
    console.error("Batch error:", err);
    error(res, "Batch xatolik");
  }
};

export const batchProgress = async (req: Request, res: Response): Promise<void> => {
  try {
    const { getBatchProgress } = await import("../services/batch-backfill");
    const p = getBatchProgress(req.companyId!);
    success(res, p);
  } catch (err) {
    error(res, "Progress olishda xatolik");
  }
};

export const batchStop = async (req: Request, res: Response): Promise<void> => {
  try {
    const { stopBatchBackfill } = await import("../services/batch-backfill");
    stopBatchBackfill(req.companyId!);
    success(res, { message: "Batch to'xtatildi" });
  } catch (err) {
    console.error("Batch stop error:", err);
    error(res, "To'xtatishda xatolik");
  }
};

export const stopAnalysis = async (req: Request, res: Response): Promise<void> => {
  try {
    stopBackfill(req.companyId!);
    // Processing dagi fayllarni pending ga qaytarish
    await prisma.audioFile.updateMany({
      where: { companyId: req.companyId, status: "processing" },
      data: { status: "pending" },
    });
    success(res, { message: "Tahlil to'xtatildi" });
  } catch (err) {
    console.error("Stop analysis error:", err);
    error(res, "To'xtatishda xatolik");
  }
};

// HTTP Range request'larini to'g'ri qayta ishlash — seek (audio skip) uchun zarur
const sendBufferWithRange = (
  req: Request,
  res: Response,
  buffer: Buffer,
  contentType: string
): void => {
  const range = req.headers.range;
  const total = buffer.length;

  res.setHeader("Content-Type", contentType);
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", "public, max-age=86400");

  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (match) {
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? parseInt(match[2], 10) : total - 1;
      if (start >= 0 && end < total && start <= end) {
        const chunk = buffer.subarray(start, end + 1);
        res.status(206);
        res.setHeader("Content-Range", `bytes ${start}-${end}/${total}`);
        res.setHeader("Content-Length", chunk.length);
        res.end(chunk);
        return;
      }
      res.status(416);
      res.setHeader("Content-Range", `bytes */${total}`);
      res.end();
      return;
    }
  }

  res.setHeader("Content-Length", total);
  res.end(buffer);
};

export const stream = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const audioFile = await prisma.audioFile.findFirst({
      where: { id, companyId: req.companyId },
      select: { fileUrl: true },
    });

    if (!audioFile) {
      error(res, "Audio fayl topilmadi", 404);
      return;
    }

    // Bitrix/tashqi audio URL'lar uchun (api2.onlinepbx.ru, va h.k.) —
    // proxy orqali yuklab klientga stream qilamiz. S3 key emas.
    const isExternalUrl =
      /^https?:\/\//.test(audioFile.fileUrl) &&
      !audioFile.fileUrl.includes("yandexcloud.net");

    if (isExternalUrl) {
      const upstream = await axios.get(audioFile.fileUrl, {
        responseType: "arraybuffer",
        timeout: 60000,
        validateStatus: () => true,
      });
      if (upstream.status >= 400) {
        error(res, `Audio yuklanmadi (${upstream.status})`, 502);
        return;
      }
      const buffer = Buffer.from(upstream.data);
      const contentType = upstream.headers["content-type"] || "audio/mpeg";
      sendBufferWithRange(req, res, buffer, contentType);
      return;
    }

    // S3 (Yandex Object Storage) dagi audiolar
    const key = getKeyFromUrl(audioFile.fileUrl);
    const buffer = await getFileBuffer(key);
    sendBufferWithRange(req, res, buffer, "audio/mpeg");
  } catch (err) {
    console.error("Stream audio error:", err);
    if (!res.headersSent) error(res, "Audio stream xatolik");
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// Sud Agent override — admin/ROP Sud qarorini qo'lda bekor qilishi
// ─────────────────────────────────────────────────────────────────────────────
export const overrideJudge = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { skipped } = req.body as { skipped?: boolean };

    // Faqat admin (company) yoki role="rop" ruxsat etiladi
    if (req.userRole !== "company") {
      if (!req.managerId) {
        error(res, "Ruxsat yo'q", 403);
        return;
      }
      const me = await prisma.manager.findUnique({
        where: { id: req.managerId },
        select: { role: true, companyId: true },
      });
      if (!me || me.role !== "rop") {
        error(res, "Faqat admin yoki ROP Sud qarorini o'zgartira oladi", 403);
        return;
      }
    }

    // AudioFile + Analysis topish (company bo'yicha filter)
    const audio = await prisma.audioFile.findFirst({
      where: { id, companyId: req.companyId },
      include: { analysis: true },
    });
    if (!audio || !audio.analysis) {
      error(res, "Audio yoki tahlil topilmadi", 404);
      return;
    }

    const newSkipped = typeof skipped === "boolean" ? skipped : !audio.analysis.judgeSkipped;
    const updated = await prisma.analysis.update({
      where: { id: audio.analysis.id },
      data: {
        judgeSkipped: newSkipped,
        judgeOverridden: true,
        judgeReason: newSkipped
          ? `${audio.analysis.judgeReason || "Sud Agent"} (admin qo'lda qo'yilgan)`
          : "Admin qo'lda bekor qildi — tahlil menejer reytingiga kiritildi",
      },
      select: { judgeSkipped: true, judgeReason: true, judgeOverridden: true },
    });

    success(res, updated);
  } catch (err) {
    console.error("Override judge error:", err);
    error(res, "Sud qarorini yangilashda xatolik");
  }
};

// Public share endpoints — auth talab qilinmaydi, faqat audio ID orqali kiriladi.
// UI/struktura xuddi protected sahifa kabi, lekin barcha mutation funksiyalar
// frontend'da yashiriladi.
export const getSharedAudio = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const audioFile = await prisma.audioFile.findUnique({
      where: { id },
      include: {
        manager: true,
        analysis: true,
      },
    });
    if (!audioFile) {
      error(res, "Audio fayl topilmadi", 404);
      return;
    }

    // EDIT-031 — public/share endpointida ham lid mas'ul menejerni qaytarish.
    const leadResponsibleManager = await resolveLeadResponsibleManager(audioFile.companyId, {
      leadId: audioFile.leadId,
      saleResponsibleManagerId: audioFile.saleResponsibleManagerId,
    });

    success(res, {
      ...audioFile,
      leadResponsibleManager:
        leadResponsibleManager && leadResponsibleManager.id !== audioFile.managerId
          ? leadResponsibleManager
          : null,
    });
  } catch (err) {
    console.error("Get shared audio error:", err);
    error(res, "Audio faylni olishda xatolik");
  }
};

export const getSharedTranscription = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const audioFile = await prisma.audioFile.findUnique({
      where: { id },
      select: { transcription: true, fileName: true },
    });
    if (!audioFile) {
      error(res, "Audio fayl topilmadi", 404);
      return;
    }
    success(res, {
      transcription: audioFile.transcription,
      fileName: audioFile.fileName,
    });
  } catch (err) {
    console.error("Get shared transcription error:", err);
    error(res, "Transkripsiyani olishda xatolik");
  }
};

export const streamSharedAudio = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const audioFile = await prisma.audioFile.findUnique({
      where: { id },
      select: { fileUrl: true },
    });
    if (!audioFile) {
      error(res, "Audio fayl topilmadi", 404);
      return;
    }

    const isExternalUrl =
      /^https?:\/\//.test(audioFile.fileUrl) &&
      !audioFile.fileUrl.includes("yandexcloud.net");

    if (isExternalUrl) {
      const upstream = await axios.get(audioFile.fileUrl, {
        responseType: "arraybuffer",
        timeout: 60000,
        validateStatus: () => true,
      });
      if (upstream.status >= 400) {
        error(res, `Audio yuklanmadi (${upstream.status})`, 502);
        return;
      }
      const buffer = Buffer.from(upstream.data);
      const contentType = upstream.headers["content-type"] || "audio/mpeg";
      sendBufferWithRange(req, res, buffer, contentType);
      return;
    }

    const key = getKeyFromUrl(audioFile.fileUrl);
    const buffer = await getFileBuffer(key);
    sendBufferWithRange(req, res, buffer, "audio/mpeg");
  } catch (err) {
    console.error("Stream shared audio error:", err);
    if (!res.headersSent) error(res, "Audio stream xatolik");
  }
};
