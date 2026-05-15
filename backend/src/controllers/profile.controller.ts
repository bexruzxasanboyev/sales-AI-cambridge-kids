import { Request, Response } from "express";
import multer from "multer";
import { prisma } from "../utils/prisma";
import { success, error } from "../utils/response";
import { extractTextFromBuffer } from "../services/extract-text";
import { YoutubeTranscript } from "youtube-transcript";
import { spawn } from "child_process";
import { transcribeAudio } from "../services/call-transcriber";
import { processDocumentReport } from "../services/document-summary";

export const getProfile = async (req: Request, res: Response): Promise<void> => {
  try {
    const company = await prisma.company.findUnique({
      where: { id: req.companyId },
      select: {
        id: true,
        name: true,
        username: true,
        plan: true,
        totalLimitHours: true,
        telegramId: true,
        telegramEnabled: true,
        sendEachAnalysis: true,
        dailySummaryEnabled: true,
        excludedPipelines: true,
        courseInfo: true,
        createdAt: true,
      },
    });

    if (!company) {
      error(res, "Kompaniya topilmadi", 404);
      return;
    }

    // Bugungi foydalanish daqiqasi
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const todayAudioFiles = await prisma.audioFile.findMany({
      where: {
        companyId: req.companyId,
        createdAt: { gte: today },
      },
      select: { duration: true },
    });

    const usedSeconds = todayAudioFiles.reduce(
      (sum, f) => sum + (f.duration || 0),
      0
    );
    const usedMinutes = Math.round(usedSeconds / 60);

    // Menejerlar soni
    const managersCount = await prisma.manager.count({
      where: { companyId: req.companyId },
    });

    const activeManagers = await prisma.manager.count({
      where: { companyId: req.companyId, isActive: true },
    });

    // Voronkalar soni
    const voronkaResult = await prisma.audioFile.findMany({
      where: { companyId: req.companyId, pipelineName: { not: null } },
      select: { pipelineName: true },
      distinct: ["pipelineName"],
    });
    const voronkaCount = voronkaResult.length;

    // Umumiy audiolar va davomiyligi
    const allAudio = await prisma.audioFile.findMany({
      where: { companyId: req.companyId },
      select: { duration: true, status: true },
    });
    const totalAudioFiles = allAudio.length;
    const totalAudioDuration = allAudio.reduce((s, f) => s + (f.duration || 0), 0);

    // Tahlil qilingan audiolar
    const analyzedAudio = allAudio.filter((f) => f.status === "done");
    const analyzedAudioFiles = analyzedAudio.length;
    const analyzedAudioDuration = analyzedAudio.reduce((s, f) => s + (f.duration || 0), 0);

    // Manager bo'lsa o'z ma'lumotlarini ham qo'sh
    let managerProfile: any = null;
    if (req.managerId) {
      const mgr = await prisma.manager.findUnique({
        where: { id: req.managerId },
        select: { id: true, name: true, email: true, role: true, telegramId: true, photoUrl: true, customPhotoUrl: true },
      });
      const myAudios = await prisma.audioFile.count({ where: { managerId: req.managerId, status: "done" } });
      const myAnalysis = await prisma.audioFile.findMany({
        where: { managerId: req.managerId, status: "done" },
        include: { analysis: { select: { overallScore: true } } },
      });
      const scores = myAnalysis.map(a => a.analysis?.overallScore).filter((s): s is number => !!s);
      const avgScore = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
      managerProfile = { ...mgr, totalAudios: myAudios, avgScore };
    }

    success(res, {
      ...company,
      usedMinutesToday: usedMinutes,
      managersCount,
      activeManagers,
      inactiveManagers: managersCount - activeManagers,
      voronkaCount,
      totalAudioFiles,
      totalAudioDuration,
      analyzedAudioFiles,
      analyzedAudioDuration,
      managerProfile,
    });
  } catch (err) {
    console.error("Get profile error:", err);
    error(res, "Profil ma'lumotlarini olishda xatolik");
  }
};

export const updateProfile = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, email, courseInfo } = req.body as {
      name?: string;
      email?: string;
      courseInfo?: string;
    };
    const data: Record<string, unknown> = {};
    if (name) data.name = name;
    if (email) data.username = email;
    // courseInfo: bo'sh string ham tozalash uchun yuborish mumkin
    if (typeof courseInfo === "string") data.courseInfo = courseInfo;

    const updated = await prisma.company.update({
      where: { id: req.companyId },
      data,
      select: {
        id: true,
        name: true,
        username: true,
        plan: true,
        totalLimitHours: true,
        courseInfo: true,
        createdAt: true,
      },
    });

    success(res, updated);
  } catch (err) {
    console.error("Update profile error:", err);
    error(res, "Profilni yangilashda xatolik");
  }
};

export const updateNotifications = async (req: Request, res: Response): Promise<void> => {
  try {
    const { telegramEnabled, sendEachAnalysis, dailySummaryEnabled } = req.body;

    const updated = await prisma.company.update({
      where: { id: req.companyId },
      data: {
        telegramEnabled,
        sendEachAnalysis,
        dailySummaryEnabled,
      },
      select: {
        telegramEnabled: true,
        sendEachAnalysis: true,
        dailySummaryEnabled: true,
      },
    });

    success(res, updated);
  } catch (err) {
    console.error("Update notifications error:", err);
    error(res, "Bildirishnomalarni yangilashda xatolik");
  }
};

export const connectTelegram = async (req: Request, res: Response): Promise<void> => {
  try {
    const botName = process.env.TELEGRAM_BOT_NAME || "salesai_bot";
    const deepLink = `https://t.me/${botName}?start=${req.companyId}`;

    success(res, { link: deepLink });
  } catch (err) {
    console.error("Connect telegram error:", err);
    error(res, "Telegram ulashda xatolik");
  }
};

export const updateExcludedPipelines = async (req: Request, res: Response): Promise<void> => {
  try {
    const { excludedPipelines } = req.body;

    if (!Array.isArray(excludedPipelines)) {
      error(res, "excludedPipelines array bo'lishi kerak", 400);
      return;
    }

    const updated = await prisma.company.update({
      where: { id: req.companyId },
      data: { excludedPipelines },
      select: { excludedPipelines: true },
    });

    // Excluded pipeline dagi isSale larni false qilish
    if (excludedPipelines.length > 0) {
      await prisma.audioFile.updateMany({
        where: { companyId: req.companyId!, isSale: true, pipelineName: { in: excludedPipelines } },
        data: { isSale: false },
      });
    }

    success(res, updated);
  } catch (err) {
    console.error("Update excluded pipelines error:", err);
    error(res, "Voronka sozlamalarini yangilashda xatolik");
  }
};

export const disconnectTelegram = async (req: Request, res: Response): Promise<void> => {
  try {
    await prisma.company.update({
      where: { id: req.companyId },
      data: {
        telegramId: null,
        telegramEnabled: false,
      },
    });

    success(res, { message: "Telegram uzildi" });
  } catch (err) {
    console.error("Disconnect telegram error:", err);
    error(res, "Telegram uzishda xatolik");
  }
};

export const changePassword = async (req: Request, res: Response): Promise<void> => {
  try {
    const { password } = req.body;
    if (!password || password.length < 4) {
      error(res, "Parol kamida 4 ta belgidan iborat bo'lishi kerak", 400);
      return;
    }
    const bcrypt = require("bcryptjs");
    const hash = await bcrypt.hash(password, 10);

    if (req.userRole === "company") {
      await prisma.company.update({
        where: { id: req.companyId },
        data: { password: hash },
      });
    } else if (req.managerId) {
      await prisma.manager.update({
        where: { id: req.managerId },
        data: { password: hash },
      });
    }
    success(res, { ok: true });
  } catch (err) {
    console.error("Change password error:", err);
    error(res, "Parolni o'zgartirishda xatolik");
  }
};

// ===== Hujjatlar (RAG) =====

const ALLOWED_MIME_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "text/markdown": "md",
  "text/plain": "txt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
};

export const uploadStorage = multer.memoryStorage();
export const uploadMiddleware = multer({
  storage: uploadStorage,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB
}).single("file");

export const uploadDocument = async (req: Request, res: Response): Promise<void> => {
  if (!req.file) {
    error(res, "Fayl topilmadi", 400);
    return;
  }

  const mimeType = req.file.mimetype;
  const filename = req.file.originalname || "";
  const ext = filename.split(".").pop()?.toLowerCase() || "";

  let fileType = ALLOWED_MIME_TYPES[mimeType];
  if (!fileType && ext === "md") fileType = "md";
  if (!fileType && ext === "txt") fileType = "txt";
  if (!fileType && ext === "pptx") fileType = "pptx";

  if (!fileType) {
    error(res, "Qabul qilinmaydigan format (pdf, md, txt, pptx)", 400);
    return;
  }

  try {
    const content = await extractTextFromBuffer(req.file.buffer, fileType, filename);
    const doc = await prisma.companyDocument.create({
      data: {
        companyId: req.companyId!,
        filename: req.file.originalname,
        fileType,
        content,
        size: req.file.size,
      },
    });
    processDocumentReport(doc.id).catch(() => {});
    success(res, doc, 201);
  } catch (err) {
    console.error("Upload document error:", err);
    error(res, "Hujjat yuklashda xatolik");
  }
};

export const listDocuments = async (req: Request, res: Response): Promise<void> => {
  try {
    const docs = await prisma.companyDocument.findMany({
      where: { companyId: req.companyId },
      select: { id: true, filename: true, fileType: true, size: true, createdAt: true, content: true, reportStatus: true, summary: true },
      orderBy: { createdAt: "desc" },
    });
    success(res, docs);
  } catch (err) {
    console.error("List documents error:", err);
    error(res, "Hujjatlar ro'yxatini olishda xatolik");
  }
};

export const deleteDocument = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    await prisma.companyDocument.deleteMany({
      where: { id, companyId: req.companyId },
    });
    success(res, { deleted: true });
  } catch (err) {
    console.error("Delete document error:", err);
    error(res, "Hujjatni o'chirishda xatolik");
  }
};

export const getDocumentDetail = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const doc = await (prisma as any).companyDocument.findFirst({
      where: { id, companyId: req.companyId },
    });
    if (!doc) {
      error(res, "Hujjat topilmadi", 404);
      return;
    }
    success(res, {
      id: doc.id,
      filename: doc.filename,
      fileType: doc.fileType,
      size: doc.size,
      createdAt: doc.createdAt,
      summary: doc.summary,
      topics: doc.topics,
      keyPoints: doc.keyPoints,
      applications: doc.applications,
      conclusion: doc.conclusion,
      reportStatus: doc.reportStatus,
      content: doc.content || "",
      contentLength: (doc.content || "").length,
    });
  } catch (err) {
    console.error("Get document detail error:", err);
    error(res, "Hujjat tafsilotlarini olishda xatolik");
  }
};

export const regenerateDocumentReport = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const doc = await (prisma as any).companyDocument.findFirst({
      where: { id, companyId: req.companyId },
      select: { id: true },
    });
    if (!doc) {
      error(res, "Hujjat topilmadi", 404);
      return;
    }
    await (prisma as any).companyDocument.update({
      where: { id },
      data: { reportStatus: "pending" },
    });
    processDocumentReport(id).catch(() => {});
    success(res, { ok: true });
  } catch (err) {
    console.error("Regenerate doc report error:", err);
    error(res, "Hisobotni qayta yaratishda xatolik");
  }
};

// ===== YouTube transcript =====
export const uploadYoutube = async (req: Request, res: Response): Promise<void> => {
  try {
    const { url, title } = req.body as { url?: string; title?: string };
    if (!url || !/youtube\.com|youtu\.be/.test(url)) {
      error(res, "YouTube URL noto'g'ri", 400);
      return;
    }
    let transcript: { text: string }[] = [];
    try {
      transcript = await YoutubeTranscript.fetchTranscript(url, { lang: "uz" }).catch(async () =>
        YoutubeTranscript.fetchTranscript(url, { lang: "ru" }).catch(async () =>
          YoutubeTranscript.fetchTranscript(url, { lang: "en" }).catch(() => YoutubeTranscript.fetchTranscript(url))
        )
      );
    } catch (e) {
      console.error("YT fetch error:", e);
      error(res, "YouTube transkripti topilmadi (subtitr yo'q yoki video private)", 400);
      return;
    }
    const text = transcript.map((t) => t.text).join(" ").trim();
    if (text.length < 20) {
      error(res, "YouTube transkript juda qisqa yoki bo'sh", 400);
      return;
    }
    const filename = title?.trim() || `youtube-${new Date().toISOString().slice(0, 10)}.txt`;
    const doc = await (prisma as any).companyDocument.create({
      data: {
        companyId: req.companyId!,
        filename,
        fileType: "youtube",
        content: `Manba: ${url}\n\n${text}`,
        size: Buffer.byteLength(text, "utf8"),
      },
    });
    processDocumentReport(doc.id).catch(() => {});
    success(res, doc, 201);
  } catch (err) {
    console.error("Upload youtube error:", err);
    error(res, "YouTube transkripti yuklashda xatolik");
  }
};

// ===== Video upload + transcribe =====
export const videoUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 500 * 1024 * 1024 },
}).single("file");

const extractAudioFromVideo = (videoBuffer: Buffer): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const ff = spawn("ffmpeg", ["-i", "pipe:0", "-vn", "-ac", "1", "-ar", "16000", "-f", "mp3", "pipe:1"]);
    const chunks: Buffer[] = [];
    ff.stdout.on("data", (c) => chunks.push(c));
    ff.stderr.on("data", () => {});
    ff.on("error", reject);
    ff.on("close", (code) => {
      if (code === 0) resolve(Buffer.concat(chunks));
      else reject(new Error(`ffmpeg exit ${code}`));
    });
    ff.stdin.write(videoBuffer);
    ff.stdin.end();
  });

export const uploadVideo = async (req: Request, res: Response): Promise<void> => {
  if (!req.file) {
    error(res, "Video topilmadi", 400);
    return;
  }
  try {
    console.log(`[ai-training] video upload: ${req.file.originalname} ${(req.file.size / 1024 / 1024).toFixed(1)}MB`);
    const audioBuffer = await extractAudioFromVideo(req.file.buffer);
    console.log(`[ai-training] ffmpeg → audio ${(audioBuffer.length / 1024 / 1024).toFixed(1)}MB`);
    const transcription = await transcribeAudio(audioBuffer, req.file.originalname.replace(/\.[^.]+$/, ".mp3"), "Spiker", 0, true);
    if (!transcription || transcription.trim().length < 20) {
      error(res, "Video transkripti juda qisqa yoki bo'sh", 400);
      return;
    }
    const doc = await (prisma as any).companyDocument.create({
      data: {
        companyId: req.companyId!,
        filename: req.file.originalname,
        fileType: "video",
        content: transcription,
        size: req.file.size,
      },
    });
    processDocumentReport(doc.id).catch(() => {});
    success(res, doc, 201);
  } catch (err) {
    console.error("Upload video error:", err);
    error(res, "Video yuklashda yoki transkripsiya qilishda xatolik");
  }
};
