import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import { prisma } from "../utils/prisma";
import { signToken } from "../utils/jwt";
import { success, error } from "../utils/response";
import {
  generateSecret,
  verifyTotp,
  buildOtpauthUrl,
  generateBackupCodes,
} from "../utils/totp";

// EDIT-042 — Login oqimi 2FA bilan:
//   1. Username + password tekshiriladi.
//   2. Agar 2FA YOQILGAN bo'lsa: token qaytarilmaydi.
//      Frontend ikkinchi step ochadi va `POST /api/auth/2fa/login-verify` chaqiradi.
//   3. Agar 2FA YO'Q bo'lsa: oddiy oqim, JWT qaytariladi.

/**
 * 2FA login uchun qisqa muddatli "pending" token tuzilmasi.
 * 5 daqiqada amal qiladi (oddiy in-memory map — restartda yo'qoladi).
 * Production'da Redis/JWT bilan almashtirish tavsiya etiladi.
 */
interface PendingLogin {
  userId: string;
  userType: "manager" | "company";
  createdAt: number;
}
const PENDING_TTL_MS = 5 * 60 * 1000;
const pendingLogins: Map<string, PendingLogin> = new Map();

function createPendingToken(userId: string, userType: "manager" | "company"): string {
  // Tashqi sirga aralashmasdan tasodifiy token.
  const token = Buffer.from(
    `${userId}.${Date.now()}.${Math.random().toString(36).slice(2)}`
  ).toString("base64url");
  pendingLogins.set(token, { userId, userType, createdAt: Date.now() });
  // Eski tokenlarni tozalash (har set'da minimal GC).
  for (const [k, v] of pendingLogins) {
    if (Date.now() - v.createdAt > PENDING_TTL_MS) pendingLogins.delete(k);
  }
  return token;
}

function consumePendingToken(token: string): PendingLogin | null {
  const p = pendingLogins.get(token);
  if (!p) return null;
  if (Date.now() - p.createdAt > PENDING_TTL_MS) {
    pendingLogins.delete(token);
    return null;
  }
  // Bir martalik — verify uchun consume qilinadi.
  pendingLogins.delete(token);
  return p;
}

export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      error(res, "Username va parol kiritilishi shart", 400);
      return;
    }

    // 1. Company dan qidirish (username bo'yicha)
    const company = await prisma.company.findUnique({ where: { username } });
    if (company) {
      if (!company.isActive) {
        error(res, "Kompaniya faol emas", 403);
        return;
      }

      const isMatch = await bcrypt.compare(password, company.password);
      if (!isMatch) {
        error(res, "Username yoki parol noto'g'ri", 401);
        return;
      }

      // EDIT-042 — 2FA tekshiruvi
      const twoFa = await prisma.twoFactorAuth.findUnique({
        where: { userId: company.id },
      });
      if (twoFa && twoFa.enabled && twoFa.secret) {
        // Token tarqatmaymiz — pending token qaytaramiz.
        const pendingToken = createPendingToken(company.id, "company");
        success(res, {
          requiresTwoFactor: true,
          pendingToken,
          userType: "company",
          method: twoFa.method,
        });
        return;
      }

      const token = signToken(company.id, "company");

      success(res, {
        token,
        role: "company",
        company: {
          id: company.id,
          name: company.name,
          username: company.username,
          plan: company.plan,
          totalLimitHours: company.totalLimitHours,
          telegramId: company.telegramId,
          telegramEnabled: company.telegramEnabled,
          sendEachAnalysis: company.sendEachAnalysis,
          dailySummaryEnabled: company.dailySummaryEnabled,
          createdAt: company.createdAt,
        },
      });
      return;
    }

    // 2. Manager dan qidirish (email bo'yicha)
    const manager = await prisma.manager.findFirst({
      where: { email: username },
      include: { company: { select: { id: true, name: true } } },
    });

    if (!manager || !manager.password) {
      error(res, "Username yoki parol noto'g'ri", 401);
      return;
    }

    if (!manager.isActive) {
      error(res, "Sizning akkauntingiz faol emas", 403);
      return;
    }

    const isManagerMatch = await bcrypt.compare(password, manager.password);
    if (!isManagerMatch) {
      error(res, "Username yoki parol noto'g'ri", 401);
      return;
    }

    // EDIT-042 — 2FA tekshiruvi (manager)
    const managerTwoFa = await prisma.twoFactorAuth.findUnique({
      where: { userId: manager.id },
    });
    if (managerTwoFa && managerTwoFa.enabled && managerTwoFa.secret) {
      const pendingToken = createPendingToken(manager.id, "manager");
      success(res, {
        requiresTwoFactor: true,
        pendingToken,
        userType: "manager",
        method: managerTwoFa.method,
      });
      return;
    }

    const token = signToken(manager.id, "manager");

    success(res, {
      token,
      role: "manager",
      user: {
        id: manager.id,
        name: manager.name,
        email: manager.email,
        role: manager.role,
        companyId: manager.companyId,
        companyName: manager.company.name,
        canViewDashboard: manager.canViewDashboard,
        canViewAll: manager.canViewAll,
        canViewRating: manager.canViewRating,
        attendanceEnabled: manager.attendanceEnabled,
        isActive: manager.isActive,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    error(res, "Kirishda xatolik yuz berdi");
  }
};

/**
 * EDIT-042 — 2FA login step 2.
 * `pendingToken` + `code` → JWT.
 *
 * `code` 6 raqamli TOTP yoki backup code bo'lishi mumkin.
 */
export const twoFactorLoginVerify = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { pendingToken, code } = req.body;
    if (!pendingToken || !code) {
      error(res, "Pending token va kod kiritilishi shart", 400);
      return;
    }

    const pending = consumePendingToken(pendingToken);
    if (!pending) {
      error(res, "Pending token amal qilmaydi yoki muddati o'tgan", 401);
      return;
    }

    const twoFa = await prisma.twoFactorAuth.findUnique({
      where: { userId: pending.userId },
    });
    if (!twoFa || !twoFa.enabled || !twoFa.secret) {
      error(res, "2FA sozlanmagan", 400);
      return;
    }

    // 1. TOTP tekshiruvi
    let ok = verifyTotp(twoFa.secret, String(code).trim());

    // 2. Backup code tekshiruvi (agar TOTP mos kelmasa)
    let usedBackupCode: string | null = null;
    if (!ok) {
      const normalized = String(code).trim().toUpperCase();
      if (twoFa.backupCodes.includes(normalized)) {
        ok = true;
        usedBackupCode = normalized;
      }
    }

    if (!ok) {
      error(res, "Kod noto'g'ri", 401);
      return;
    }

    // Backup code ishlatilgan bo'lsa — list'dan olib tashlanadi (bir martalik).
    if (usedBackupCode) {
      await prisma.twoFactorAuth.update({
        where: { id: twoFa.id },
        data: {
          backupCodes: twoFa.backupCodes.filter((c) => c !== usedBackupCode),
          lastUsedAt: new Date(),
        },
      });
    } else {
      await prisma.twoFactorAuth.update({
        where: { id: twoFa.id },
        data: { lastUsedAt: new Date() },
      });
    }

    // JWT tarqatish va foydalanuvchi ma'lumotini qaytarish — login bilan bir xil shaklda.
    if (pending.userType === "company") {
      const company = await prisma.company.findUnique({
        where: { id: pending.userId },
      });
      if (!company) {
        error(res, "Kompaniya topilmadi", 404);
        return;
      }
      const token = signToken(company.id, "company");
      success(res, {
        token,
        role: "company",
        company: {
          id: company.id,
          name: company.name,
          username: company.username,
          plan: company.plan,
          totalLimitHours: company.totalLimitHours,
          telegramId: company.telegramId,
          telegramEnabled: company.telegramEnabled,
          sendEachAnalysis: company.sendEachAnalysis,
          dailySummaryEnabled: company.dailySummaryEnabled,
          createdAt: company.createdAt,
        },
      });
      return;
    }

    // Manager
    const manager = await prisma.manager.findUnique({
      where: { id: pending.userId },
      include: { company: { select: { id: true, name: true } } },
    });
    if (!manager) {
      error(res, "Menejer topilmadi", 404);
      return;
    }
    const token = signToken(manager.id, "manager");
    success(res, {
      token,
      role: "manager",
      user: {
        id: manager.id,
        name: manager.name,
        email: manager.email,
        role: manager.role,
        companyId: manager.companyId,
        companyName: manager.company.name,
        canViewDashboard: manager.canViewDashboard,
        canViewAll: manager.canViewAll,
        canViewRating: manager.canViewRating,
        attendanceEnabled: manager.attendanceEnabled,
        isActive: manager.isActive,
      },
    });
  } catch (err) {
    console.error("2FA login verify error:", err);
    error(res, "2FA tekshiruvda xatolik yuz berdi");
  }
};

export const me = async (req: Request, res: Response): Promise<void> => {
  try {
    if (req.userRole === "manager" && req.managerId) {
      const manager = await prisma.manager.findUnique({
        where: { id: req.managerId },
        include: { company: { select: { id: true, name: true } } },
      });
      if (!manager) { error(res, "Menejer topilmadi", 404); return; }

      // EDIT-042 — `twoFactorEnabled` flag (UI'da 2FA holatini ko'rsatish uchun)
      const twoFa = await prisma.twoFactorAuth.findUnique({
        where: { userId: manager.id },
      });

      success(res, {
        role: manager.role, // sotuvchi / rop
        id: manager.id,
        name: manager.name,
        email: manager.email,
        companyId: manager.companyId,
        companyName: manager.company.name,
        canViewDashboard: manager.canViewDashboard,
        canViewAll: manager.canViewAll,
        canViewRating: manager.canViewRating,
        attendanceEnabled: manager.attendanceEnabled,
        isActive: manager.isActive,
        twoFactorEnabled: !!(twoFa && twoFa.enabled),
      });
      return;
    }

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
        createdAt: true,
      },
    });

    if (!company) { error(res, "Kompaniya topilmadi", 404); return; }

    // EDIT-042 — `twoFactorEnabled` flag (UI'da 2FA holatini ko'rsatish uchun)
    const twoFa = await prisma.twoFactorAuth.findUnique({
      where: { userId: company.id },
    });

    success(res, {
      role: "company",
      ...company,
      twoFactorEnabled: !!(twoFa && twoFa.enabled),
    });
  } catch (err) {
    console.error("Me error:", err);
    error(res, "Ma'lumotlarni olishda xatolik yuz berdi");
  }
};

/**
 * EDIT-042 — 2FA setup boshlash.
 * Foydalanuvchi profilidan "2FA yoqish" tugmasini bosadi.
 *
 * Yangi secret generatsiya qilinadi (enabled=false).
 * Frontend QR code'ni `otpauthUrl` orqali ko'rsatadi.
 * Tasdiqlash uchun `/verify`'da kod kiritilishi shart.
 */
export const setupTwoFactor = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = req.userRole === "manager" ? req.managerId : req.companyId;
    const userType: "manager" | "company" =
      req.userRole === "manager" ? "manager" : "company";

    if (!userId) {
      error(res, "Foydalanuvchi aniqlanmadi", 401);
      return;
    }

    // Login (Authenticator'da ko'rinadigan ism) — username yoki email
    let label = userId;
    if (userType === "company") {
      const c = await prisma.company.findUnique({
        where: { id: userId },
        select: { name: true, username: true },
      });
      label = c?.username || c?.name || userId;
    } else {
      const m = await prisma.manager.findUnique({
        where: { id: userId },
        select: { email: true, name: true },
      });
      label = m?.email || m?.name || userId;
    }

    const secret = generateSecret();
    const backupCodes = generateBackupCodes(8);
    const otpauthUrl = buildOtpauthUrl({
      label,
      secret,
      issuer: "SalesAI",
    });

    // Mavjud (eski/disabled) record'ni yangilash yoki yangi yaratish
    const existing = await prisma.twoFactorAuth.findUnique({
      where: { userId },
    });
    if (existing) {
      await prisma.twoFactorAuth.update({
        where: { id: existing.id },
        data: {
          secret,
          backupCodes,
          method: "totp",
          enabled: false, // verify'gacha disabled
        },
      });
    } else {
      await prisma.twoFactorAuth.create({
        data: {
          userId,
          userType,
          method: "totp",
          secret,
          backupCodes,
          enabled: false,
        },
      });
    }

    success(res, {
      secret, // Manual kiritish uchun (Authenticator ilovaga skanerlay olmasa)
      otpauthUrl, // QR code yaratish uchun (chrome.qrserver yoki Google Chart)
      backupCodes, // Foydalanuvchi saqlab qo'yishi kerak (bir marta ko'rinadi)
      label,
      issuer: "SalesAI",
    });
  } catch (err) {
    console.error("2FA setup error:", err);
    error(res, "2FA sozlashda xatolik");
  }
};

/**
 * EDIT-042 — Setup'da generatsiya qilingan secret bilan kodni tasdiqlash.
 * Muvaffaqiyatli bo'lsa, `enabled=true` qilinadi.
 */
export const verifyTwoFactor = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = req.userRole === "manager" ? req.managerId : req.companyId;
    if (!userId) {
      error(res, "Foydalanuvchi aniqlanmadi", 401);
      return;
    }

    const { code } = req.body;
    if (!code) {
      error(res, "Kod kiritilishi shart", 400);
      return;
    }

    const twoFa = await prisma.twoFactorAuth.findUnique({
      where: { userId },
    });
    if (!twoFa || !twoFa.secret) {
      error(res, "Setup boshlanmagan — avval /setup chaqiring", 400);
      return;
    }

    const ok = verifyTotp(twoFa.secret, String(code).trim());
    if (!ok) {
      error(res, "Kod noto'g'ri", 401);
      return;
    }

    await prisma.twoFactorAuth.update({
      where: { id: twoFa.id },
      data: { enabled: true, lastUsedAt: new Date() },
    });

    success(res, {
      enabled: true,
      message: "2FA muvaffaqiyatli yoqildi",
    });
  } catch (err) {
    console.error("2FA verify error:", err);
    error(res, "2FA tekshiruvda xatolik");
  }
};

/**
 * EDIT-042 — 2FA o'chirish.
 * Parol bilan tasdiqlanadi (qo'shimcha xavfsizlik). Kompaniya admini o'zining
 * yoki menejer o'zinikini o'chira oladi (faqat o'zinikini).
 */
export const disableTwoFactor = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = req.userRole === "manager" ? req.managerId : req.companyId;
    if (!userId) {
      error(res, "Foydalanuvchi aniqlanmadi", 401);
      return;
    }

    const { password } = req.body;
    if (!password) {
      error(res, "Parol kiritilishi shart", 400);
      return;
    }

    // Parolni tekshiramiz
    if (req.userRole === "company") {
      const c = await prisma.company.findUnique({ where: { id: userId } });
      if (!c || !(await bcrypt.compare(password, c.password))) {
        error(res, "Parol noto'g'ri", 401);
        return;
      }
    } else {
      const m = await prisma.manager.findUnique({ where: { id: userId } });
      if (!m || !m.password || !(await bcrypt.compare(password, m.password))) {
        error(res, "Parol noto'g'ri", 401);
        return;
      }
    }

    const twoFa = await prisma.twoFactorAuth.findUnique({
      where: { userId },
    });
    if (!twoFa) {
      success(res, { enabled: false });
      return;
    }

    // Yozuvni butunlay o'chiramiz — secret saqlamaymiz.
    await prisma.twoFactorAuth.delete({ where: { id: twoFa.id } });

    success(res, {
      enabled: false,
      message: "2FA muvaffaqiyatli o'chirildi",
    });
  } catch (err) {
    console.error("2FA disable error:", err);
    error(res, "2FA o'chirishda xatolik");
  }
};

/**
 * EDIT-042 — 2FA holatini qaytarish (UI uchun).
 * `enabled` va `hasBackupCodes` — backup kodlar borligini ko'rsatadi.
 */
export const twoFactorStatus = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = req.userRole === "manager" ? req.managerId : req.companyId;
    if (!userId) {
      error(res, "Foydalanuvchi aniqlanmadi", 401);
      return;
    }

    const twoFa = await prisma.twoFactorAuth.findUnique({
      where: { userId },
    });
    success(res, {
      enabled: !!(twoFa && twoFa.enabled),
      method: twoFa?.method || null,
      hasBackupCodes: (twoFa?.backupCodes.length ?? 0) > 0,
      backupCodesCount: twoFa?.backupCodes.length ?? 0,
      lastUsedAt: twoFa?.lastUsedAt || null,
    });
  } catch (err) {
    console.error("2FA status error:", err);
    error(res, "2FA holatini olishda xatolik");
  }
};
