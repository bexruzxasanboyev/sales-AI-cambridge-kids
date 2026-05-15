// ─────────────────────────────────────────────────────────────────────────────
// EDIT-041 — Manager AmoCRM bog'lanish statusi.
//
// "Bu menejer akkaunti anonserenga ulanganmi?" — har menejer AmoCRM
// akkauntiga ulanganligini ko'rsatish.
//
// Bog'lanish logikasi (Manager modeliga tegmaslik kerak):
//   1. Manager.id `amo_<userId>` formatida bo'lsa → AmoCRM'dan sync qilingan
//      (ulanmagan emas, sof native AmoCRM user).
//   2. SalesLead.amocrmUserId orqali bog'langan bo'lsa → AmoCRM'da
//      ish qilgan (data borligi).
//   3. AudioFile va analysis statistikasi orqali aktivlikni hisoblash.
//
// Endpointlar:
//   GET /api/managers/amocrm-status              — barcha menejerlar listi
//   GET /api/managers/:id/amocrm-status          — bitta menejer detali
//
// Faqat o'qish — yangi field qo'shilmaydi. Yangi DB jadval ham yo'q.
// ─────────────────────────────────────────────────────────────────────────────
import { Request, Response } from "express";
import { prisma } from "../utils/prisma";
import { success, error } from "../utils/response";

interface ManagerAmoStatus {
  managerId: string;
  managerName: string;
  email: string;
  role: string;
  isActive: boolean;
  // AmoCRM bog'lanish ko'rsatkichlari
  isLinkedToAmoCRM: boolean; // true = AmoCRM'dan sync qilingan
  amocrmUserId: string | null; // amo_xxx → xxx
  linkSource: "amocrm_sync" | "sales_lead" | "manual" | "none";
  // AmoCRM ish ko'rsatkichlari
  salesLeadCount: number; // SalesLead'da nechta yozuvi bor
  audioFileCount: number; // AudioFile'da nechta yozuvi bor
  lastActivityAt: Date | null; // oxirgi audio yoki sales lead sanasi
  // Tavsiyalar (UI uchun)
  warning: string | null; // "AmoCRM'ga ulanmagan", "Faol emas", va h.k.
}

// Manager.id'dan AmoCRM user ID'ni chiqarish
const extractAmocrmUserId = (managerId: string): string | null => {
  if (managerId.startsWith("amo_")) {
    const userId = managerId.slice(4);
    return userId || null;
  }
  return null;
};

// ─── GET /api/managers/amocrm-status — barcha menejerlar listi ──────────────
export async function listAmoCRMStatus(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }

  // Filter — connected (ulanganlar) yoki disconnected (ulanmaganlar)
  const filter = (req.query.filter as string) || "all"; // "all" | "connected" | "disconnected"
  const includeInactive =
    req.query.includeInactive === "1" || req.query.includeInactive === "true";

  // Barcha menejerlar
  const managers = await prisma.manager.findMany({
    where: {
      companyId: req.companyId,
      ...(includeInactive ? {} : { isActive: true }),
    },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
    },
  });

  if (managers.length === 0) {
    success(res, {
      total: 0,
      connected: 0,
      disconnected: 0,
      managers: [],
    });
    return;
  }

  // SalesLead'lar bo'yicha amocrmUserId mapping (bir menejer uchun
  // nechta lead bor — count + last activity)
  const managerIds = managers.map((m) => m.id);

  const salesLeadStats = await prisma.salesLead.groupBy({
    by: ["responsibleManagerId", "amocrmUserId"],
    where: {
      companyId: req.companyId,
      responsibleManagerId: { in: managerIds },
    },
    _count: { id: true },
    _max: { leadCreatedAt: true },
  });

  const audioStats = await prisma.audioFile.groupBy({
    by: ["managerId"],
    where: {
      companyId: req.companyId,
      managerId: { in: managerIds },
    },
    _count: { id: true },
    _max: { createdAt: true },
  });

  // Map'larga to'playmiz
  const salesLeadByMgr = new Map<
    string,
    { count: number; lastAt: Date | null; amocrmUserIds: Set<string> }
  >();
  for (const r of salesLeadStats) {
    if (!r.responsibleManagerId) continue;
    const cur = salesLeadByMgr.get(r.responsibleManagerId) || {
      count: 0,
      lastAt: null as Date | null,
      amocrmUserIds: new Set<string>(),
    };
    cur.count += r._count.id;
    if (r._max.leadCreatedAt && (!cur.lastAt || r._max.leadCreatedAt > cur.lastAt)) {
      cur.lastAt = r._max.leadCreatedAt;
    }
    if (r.amocrmUserId) cur.amocrmUserIds.add(r.amocrmUserId);
    salesLeadByMgr.set(r.responsibleManagerId, cur);
  }

  const audioByMgr = new Map<string, { count: number; lastAt: Date | null }>();
  for (const r of audioStats) {
    if (!r.managerId) continue;
    audioByMgr.set(r.managerId, {
      count: r._count.id,
      lastAt: r._max.createdAt ?? null,
    });
  }

  // Har menejer uchun status hisoblaymiz
  const results: ManagerAmoStatus[] = managers.map((m) => {
    const amocrmIdFromPrefix = extractAmocrmUserId(m.id);
    const slStats = salesLeadByMgr.get(m.id);
    const aStats = audioByMgr.get(m.id);

    // Bog'lanish logikasi
    let linkSource: ManagerAmoStatus["linkSource"] = "none";
    let amocrmUserId: string | null = null;
    let isLinked = false;

    if (amocrmIdFromPrefix) {
      linkSource = "amocrm_sync";
      amocrmUserId = amocrmIdFromPrefix;
      isLinked = true;
    } else if (slStats && slStats.amocrmUserIds.size > 0) {
      linkSource = "sales_lead";
      amocrmUserId = [...slStats.amocrmUserIds][0];
      isLinked = true;
    } else if (aStats && aStats.count > 0) {
      // Audio bor, lekin AmoCRM'da yo'q — manual menejer
      linkSource = "manual";
      isLinked = false;
    }

    // Oxirgi aktivlik sanasi
    const lastActivityAt = (() => {
      const dates = [slStats?.lastAt, aStats?.lastAt].filter(
        (d): d is Date => d instanceof Date
      );
      if (dates.length === 0) return null;
      return new Date(Math.max(...dates.map((d) => d.getTime())));
    })();

    // Ogohlantirish
    let warning: string | null = null;
    if (!isLinked && m.isActive) {
      warning = "AmoCRM'ga ulanmagan — sotuvlar tracking qilinmaydi";
    } else if (isLinked && !lastActivityAt) {
      warning = "Bog'langan, lekin hech qachon aktiv emas";
    } else if (lastActivityAt) {
      const days = Math.floor(
        (Date.now() - lastActivityAt.getTime()) / (1000 * 60 * 60 * 24)
      );
      if (days > 30) {
        warning = `Oxirgi aktivlik ${days} kun oldin`;
      }
    }
    if (!m.isActive) {
      warning = "Menejer faolsizlantirilgan";
    }

    return {
      managerId: m.id,
      managerName: m.name,
      email: m.email,
      role: m.role,
      isActive: m.isActive,
      isLinkedToAmoCRM: isLinked,
      amocrmUserId,
      linkSource,
      salesLeadCount: slStats?.count ?? 0,
      audioFileCount: aStats?.count ?? 0,
      lastActivityAt,
      warning,
    };
  });

  // Filter qo'llanish
  let filtered = results;
  if (filter === "connected") {
    filtered = results.filter((r) => r.isLinkedToAmoCRM);
  } else if (filter === "disconnected") {
    filtered = results.filter((r) => !r.isLinkedToAmoCRM);
  }

  const connected = results.filter((r) => r.isLinkedToAmoCRM).length;
  const disconnected = results.length - connected;

  success(res, {
    total: results.length,
    connected,
    disconnected,
    managers: filtered,
  });
}

// ─── GET /api/managers/:id/amocrm-status — bitta menejer detali ─────────────
export async function getAmoCRMStatus(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.companyId) {
    error(res, "Avtorizatsiya kerak", 401);
    return;
  }

  const managerId = req.params.id;
  const manager = await prisma.manager.findFirst({
    where: { id: managerId, companyId: req.companyId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });
  if (!manager) {
    error(res, "Menejer topilmadi", 404);
    return;
  }

  // Manager faqat o'zini ko'radi (admin barchasini)
  if (req.userRole === "manager" && req.managerId !== managerId) {
    error(res, "Faqat o'z statusingizni ko'rishingiz mumkin", 403);
    return;
  }

  const amocrmIdFromPrefix = extractAmocrmUserId(manager.id);

  // SalesLead aggregate
  const slGroup = await prisma.salesLead.groupBy({
    by: ["amocrmUserId"],
    where: {
      companyId: req.companyId,
      responsibleManagerId: manager.id,
    },
    _count: { id: true },
    _max: { leadCreatedAt: true },
    _min: { leadCreatedAt: true },
  });

  const slCount = slGroup.reduce((s, g) => s + g._count.id, 0);
  const amocrmUserIds = slGroup
    .map((g) => g.amocrmUserId)
    .filter((v): v is string => v !== null);

  const slMaxDate = slGroup
    .map((g) => g._max.leadCreatedAt)
    .filter((d): d is Date => d instanceof Date)
    .sort((a, b) => b.getTime() - a.getTime())[0];

  const slMinDate = slGroup
    .map((g) => g._min.leadCreatedAt)
    .filter((d): d is Date => d instanceof Date)
    .sort((a, b) => a.getTime() - b.getTime())[0];

  // AudioFile aggregate
  const audioStat = await prisma.audioFile.aggregate({
    where: {
      companyId: req.companyId,
      managerId: manager.id,
    },
    _count: { id: true },
    _max: { createdAt: true },
    _min: { createdAt: true },
  });

  // Bog'lanish logikasi
  let linkSource: ManagerAmoStatus["linkSource"] = "none";
  let amocrmUserId: string | null = null;
  let isLinked = false;

  if (amocrmIdFromPrefix) {
    linkSource = "amocrm_sync";
    amocrmUserId = amocrmIdFromPrefix;
    isLinked = true;
  } else if (amocrmUserIds.length > 0) {
    linkSource = "sales_lead";
    amocrmUserId = amocrmUserIds[0];
    isLinked = true;
  } else if ((audioStat._count.id || 0) > 0) {
    linkSource = "manual";
    isLinked = false;
  }

  // Oxirgi va birinchi aktivlik
  const lastActivityAt = (() => {
    const dates = [slMaxDate, audioStat._max.createdAt].filter(
      (d): d is Date => d instanceof Date
    );
    if (dates.length === 0) return null;
    return new Date(Math.max(...dates.map((d) => d.getTime())));
  })();

  const firstActivityAt = (() => {
    const dates = [slMinDate, audioStat._min.createdAt].filter(
      (d): d is Date => d instanceof Date
    );
    if (dates.length === 0) return null;
    return new Date(Math.min(...dates.map((d) => d.getTime())));
  })();

  // Bog'lanishni ulash bo'yicha ko'rsatma
  let actionRecommendation: string | null = null;
  if (!isLinked) {
    actionRecommendation =
      "AmoCRM /api/managers/sync-bitrix endpoint'ini ishga tushiring yoki manager.id'sini 'amo_<userId>' formatida o'zgartiring.";
  } else if (linkSource === "sales_lead" && !amocrmIdFromPrefix) {
    actionRecommendation =
      "SalesLead'larda topildi, lekin manager.id 'amo_' prefiks bilan emas. Sync orqali normalize qilish tavsiya etiladi.";
  }

  success(res, {
    managerId: manager.id,
    managerName: manager.name,
    email: manager.email,
    role: manager.role,
    isActive: manager.isActive,
    createdAt: manager.createdAt,
    isLinkedToAmoCRM: isLinked,
    amocrmUserId,
    linkSource,
    salesLeadCount: slCount,
    audioFileCount: audioStat._count.id || 0,
    firstActivityAt,
    lastActivityAt,
    actionRecommendation,
  });
}
