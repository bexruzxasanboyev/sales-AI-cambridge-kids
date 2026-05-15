/**
 * Smart Playlists (B3-6) + Haftalik snapshot (EDIT-033) + Voice Awards (EDIT-034)
 *
 * 1. Real-time playlist'lar — `getPlaylist()` orqali, sotuvchi va menejer
 *    UI'sida coaching kolleksiyalari sifatida ishlatiladi.
 *
 * 2. Haftalik snapshot — `generateWeeklyPlaylists()` yakshanba 22:00 (Asia/Tashkent)
 *    har kompaniya uchun 8 kategoriya bo'yicha top audio'larni `SmartPlaylist`
 *    jadvalida saqlaydi. Frontend hafta-picker orqali tarixiy hafta'larni ko'radi.
 *
 * 3. Haftalik Voice Awards (EDIT-034) — `generateWeeklyAwards()` per kategoriya
 *    bitta g'olibni `WeeklyAward` jadvalida saqlaydi va Telegram orqali e'lon
 *    qilinadi (`weekly-reports.ts → sendWeeklyAwards`).
 */

import { prisma } from "../utils/prisma";

export type PlaylistKey =
  | "best_discovery"
  | "objection_wins"
  | "problem_calls"
  | "hot_leads"
  | "speech_violations"
  | "open_endings"
  | "thinking_objections"
  | "top_performer_calls"
  | "won_this_week"
  | "lost_this_week";

export interface PlaylistDefinition {
  key: PlaylistKey;
  name: string;
  description: string;
  emoji: string;
}

export const PLAYLIST_DEFINITIONS: PlaylistDefinition[] = [
  {
    key: "best_discovery",
    name: "Eng yaxshi kashfiyot qo'ng'iroqlari",
    description: "Yuqori ball + ehtiyoj aniqlash yaxshi bajarilgan",
    emoji: "🎯",
  },
  {
    key: "objection_wins",
    name: "E'tiroz bilan g'alaba",
    description: "E'tiroz kelib ham sotuv yopilgan qo'ng'iroqlar",
    emoji: "🏆",
  },
  {
    key: "problem_calls",
    name: "Muammoli qo'ng'iroqlar",
    description: "3+ xato bo'lgan — o'rganish uchun",
    emoji: "⚠️",
  },
  {
    key: "hot_leads",
    name: "Issiq lidlar",
    description: "Lead heat score 75+",
    emoji: "🔥",
  },
  {
    key: "speech_violations",
    name: "Nutq nisbati xatosi",
    description: "Menejer 70%+ gapirgan qo'ng'iroqlar",
    emoji: "🔇",
  },
  {
    key: "open_endings",
    name: "Ochiq yakunlangan",
    description: "Keyingi qadam belgilanmagan — o'rganish uchun",
    emoji: "🌀",
  },
  {
    key: "thinking_objections",
    name: "'O'ylayman' e'tirozi",
    description: "Mijoz 'keyin aytaman' dedi — qayta ishlash kerak",
    emoji: "🤔",
  },
  {
    key: "top_performer_calls",
    name: "Top performer qo'ng'iroqlari",
    description: "Kompaniyaning eng yaxshi sotuvchisining so'nggi qo'ng'iroqlari",
    emoji: "⭐",
  },
  {
    key: "won_this_week",
    name: "Bu hafta yutilgan",
    description: "Oxirgi 7 kun ichida yopilgan sotuvlar",
    emoji: "✅",
  },
  {
    key: "lost_this_week",
    name: "Bu hafta yo'qotilgan",
    description: "Oxirgi 7 kun ichida — nimada xato qilindi",
    emoji: "❌",
  },
];

export interface PlaylistItem {
  audioFileId: string;
  callDate: string | null;
  managerName: string | null;
  phoneNumber: string | null;
  duration: number | null;
  score: number | null;
  summary: string | null;
  isSale: boolean;
  topObjection: string | null;
}

/**
 * Playlist natijalarini olish.
 */
export async function getPlaylist(
  companyId: string,
  key: PlaylistKey,
  options: { managerId?: string; limit?: number } = {}
): Promise<{ key: PlaylistKey; items: PlaylistItem[]; total: number }> {
  const limit = Math.min(100, options.limit || 30);
  const managerFilter = options.managerId ? { managerId: options.managerId } : {};

  const common = {
    companyId,
    status: "done",
    ...managerFilter,
  };

  let where: any = common;

  switch (key) {
    case "best_discovery":
      where = {
        ...common,
        analysis: { overallScore: { gte: 80 } },
      };
      break;

    case "objection_wins":
      where = {
        ...common,
        isSale: true,
      };
      break;

    case "problem_calls":
      where = {
        ...common,
        // errors array 3+ — Prisma Json filter
      };
      break;

    case "hot_leads":
      where = {
        ...common,
        analysis: { leadHeatScore: { gte: 75 } },
      };
      break;

    case "speech_violations":
      where = {
        ...common,
        analysis: { managerSpeech: { gt: 70 } },
      };
      break;

    case "thinking_objections":
      where = {
        ...common,
        analysis: {
          requiresFollowup: true,
          followupReason: "thinking",
        },
      };
      break;

    case "won_this_week": {
      const since = new Date();
      since.setDate(since.getDate() - 7);
      where = { ...common, isSale: true, saleClosedAt: { gte: since } };
      break;
    }

    case "lost_this_week": {
      const since = new Date();
      since.setDate(since.getDate() - 7);
      where = {
        ...common,
        createdAt: { gte: since },
        isSale: false,
        analysis: { overallScore: { lt: 50 } },
      };
      break;
    }

    case "top_performer_calls": {
      // Company top performer'ni topamiz
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { topPerformerPlaybook: true },
      });
      const playbook = company?.topPerformerPlaybook as Record<string, any> | null;
      const topId = playbook?.managerId as string | undefined;
      if (!topId) return { key, items: [], total: 0 };
      where = { ...common, managerId: topId, isSale: true };
      break;
    }

    case "open_endings":
    default:
      where = common;
  }

  const raw = await prisma.audioFile.findMany({
    where,
    orderBy: { callDate: "desc" },
    take: limit,
    include: {
      manager: { select: { name: true } },
      analysis: {
        select: {
          overallScore: true,
          summary: true,
          objections: true,
          errors: true,
        },
      },
    },
  });

  // Post-filter for keys that need in-JSON filtering
  let filtered = raw;

  if (key === "problem_calls") {
    filtered = raw.filter((r) => {
      const errs = (r.analysis?.errors as unknown[]) || [];
      return errs.length >= 3;
    });
  }

  if (key === "open_endings") {
    filtered = raw.filter((r) => {
      const errs = (r.analysis?.errors as Array<{ type: string }>) || [];
      return errs.some((e) => e.type === "Yakunlash zaif");
    });
  }

  const items: PlaylistItem[] = filtered.map((r) => {
    const objs = (r.analysis?.objections as Array<{ type: string; count: number }>) || [];
    const topObjection = objs.sort((a, b) => b.count - a.count)[0]?.type || null;
    return {
      audioFileId: r.id,
      callDate: r.callDate?.toISOString() || null,
      managerName: r.manager?.name || null,
      phoneNumber: r.phoneNumber,
      duration: r.duration,
      score: r.analysis?.overallScore ?? null,
      summary: r.analysis?.summary?.slice(0, 200) || null,
      isSale: r.isSale || false,
      topObjection,
    };
  });

  return { key, items, total: items.length };
}

// ════════════════════════════════════════════════════════════════════════
// EDIT-033 — Haftalik Smart Playlist snapshot
// ════════════════════════════════════════════════════════════════════════

export type WeeklyPlaylistCategory =
  | "best_call"            // Eng yuqori audit score audio
  | "best_hot_lead"        // Issiqliklar bilan eng yaxshi suhbat
  | "best_objection_win"   // E'tirozlardan keyin sotuvni yopgan audio
  | "open_ending_best"     // Ochiq yakunlangan + score yaxshi
  | "won_week"             // Bu hafta yutilgan sotuvlar
  | "lost_week"            // Bu hafta yo'qotilgan + score past
  | "best_seller_week"     // Eng yaxshi sotuvchi (eng ko'p to'liq sotuv)
  | "weakest_seller_week"; // Eng oxirgi avliyo (eng past performance)

export interface WeeklyPlaylistDefinition {
  category: WeeklyPlaylistCategory;
  name: string;
  description: string;
  emoji: string;
}

export const WEEKLY_PLAYLIST_DEFINITIONS: WeeklyPlaylistDefinition[] = [
  {
    category: "best_call",
    name: "Bu hafta eng yaxshi gaplash",
    description: "Eng yuqori audit ball — etalon namuna",
    emoji: "🏆",
  },
  {
    category: "best_hot_lead",
    name: "Issiqliklar bilan eng yaxshi suhbat",
    description: "Issiq lid (heat 75+) bilan yuqori ballda yakunlangan",
    emoji: "🔥",
  },
  {
    category: "best_objection_win",
    name: "E'tirozlar bilan eng yaxshi",
    description: "Mijoz e'tiroz aytdi, lekin sotuvni yopib oldi",
    emoji: "💪",
  },
  {
    category: "open_ending_best",
    name: "Ochiq yakunlangan (eng yaxshi)",
    description: "Follow-up kerak bo'lib turibdi, lekin suhbat sifat yuqori",
    emoji: "🔄",
  },
  {
    category: "won_week",
    name: "Hafta yutilgan",
    description: "Bu hafta yopilgan to'liq sotuvlar",
    emoji: "✅",
  },
  {
    category: "lost_week",
    name: "Hafta yo'qotilgan",
    description: "Bu hafta yopilgan, lekin lost — o'rganish uchun",
    emoji: "❌",
  },
  {
    category: "best_seller_week",
    name: "Eng yaxshi sotuvchi (hafta)",
    description: "Eng ko'p to'liq sotuv qilgan menejerning audio'lari",
    emoji: "⭐",
  },
  {
    category: "weakest_seller_week",
    name: "Eng oxirgi avliyo",
    description: "Bu hafta eng past performance — motivatsiya uchun",
    emoji: "🆘",
  },
];

/**
 * Berilgan sanani Toshkent vaqtidagi hafta dushanba 00:00'iga aylantiradi.
 * Qaytariladigan Date — UTC midnight, lekin Toshkent kalendar dushanbasi:
 *   masalan, 2026-05-11 (dushanba) → `new Date(Date.UTC(2026, 4, 11))`.
 * `@db.Date` column (date-only) bilan to'g'ri ishlaydi.
 */
export function getWeekStart(now: Date = new Date()): Date {
  const TASHKENT_OFFSET = 5;
  // Hozirgi UTC vaqtni Toshkent kalendar kuniga aylantiramiz
  const tashkent = new Date(now.getTime() + TASHKENT_OFFSET * 3600 * 1000);
  const dow = tashkent.getUTCDay(); // 0 = yakshanba, 1 = dushanba
  // Dushanba'gacha qancha kun orqaga: yakshanba uchun -6, dushanba uchun 0
  const daysSinceMonday = (dow + 6) % 7;
  const ws = new Date(tashkent);
  ws.setUTCDate(ws.getUTCDate() - daysSinceMonday);
  // Toshkent dushanba kalendar sanasini UTC midnight sifatida qaytaramiz
  return new Date(Date.UTC(ws.getUTCFullYear(), ws.getUTCMonth(), ws.getUTCDate()));
}

/**
 * Hafta dushanba 00:00 Toshkent → keyingi dushanba 00:00 Toshkent.
 * `weekStart` parametri `getWeekStart` natijasi (UTC midnight, kalendar dushanba).
 * Filter range Toshkent vaqtidagi haftani UTC vaqtida ifodalaydi:
 *   start = Toshkent dushanba 00:00 = UTC yakshanba 19:00
 *   end = Toshkent keyingi dushanba 00:00 = UTC yakshanba 19:00 (8-kun)
 */
function getWeekRange(weekStart: Date): { start: Date; end: Date } {
  const TASHKENT_OFFSET = 5;
  // weekStart = UTC midnight Toshkent kalendar dushanba (masalan, 2026-05-11 00:00 UTC)
  // Bu degani Toshkent dushanba 00:00 = UTC yakshanba (10-may) 19:00
  const start = new Date(weekStart.getTime() - TASHKENT_OFFSET * 3600 * 1000);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 7);
  return { start, end };
}

/**
 * Kompaniya uchun haftalik playlist'larni generatsiya qiladi va DB'ga upsert qiladi.
 * Idempotent — `(companyId, weekStart, category)` unique.
 */
export async function generateWeeklyPlaylists(
  companyId: string,
  weekStart: Date,
): Promise<{ category: WeeklyPlaylistCategory; count: number }[]> {
  const { start, end } = getWeekRange(weekStart);
  const LIMIT = 10;
  const results: { category: WeeklyPlaylistCategory; count: number }[] = [];

  // 1. best_call — eng yuqori overallScore audio (top 10)
  {
    const rows = await prisma.audioFile.findMany({
      where: {
        companyId,
        status: "done",
        callDate: { gte: start, lt: end },
        analysis: { isNot: null },
      },
      include: {
        analysis: { select: { overallScore: true } },
        manager: { select: { name: true } },
      },
    });
    const top = rows
      .filter((r) => (r.analysis?.overallScore ?? 0) > 0)
      .sort((a, b) => (b.analysis?.overallScore ?? 0) - (a.analysis?.overallScore ?? 0))
      .slice(0, LIMIT);
    const ids = top.map((r) => r.id);
    const bestScore = top[0]?.analysis?.overallScore ?? 0;
    const bestManager = top[0]?.manager?.name || "—";
    await upsertPlaylist(companyId, weekStart, "best_call", ids, {
      rationale: ids.length
        ? `Eng yuqori ball: ${bestScore}/100 — ${bestManager}`
        : "Bu hafta hech qanday tahlil topilmadi",
      meta: { topScore: bestScore, topManagerName: bestManager },
    });
    results.push({ category: "best_call", count: ids.length });
  }

  // 2. best_hot_lead — leadHeatScore >= 75 + overallScore yaxshi
  {
    const rows = await prisma.audioFile.findMany({
      where: {
        companyId,
        status: "done",
        callDate: { gte: start, lt: end },
        analysis: { leadHeatScore: { gte: 75 } },
      },
      include: {
        analysis: { select: { overallScore: true, leadHeatScore: true } },
      },
    });
    const top = rows
      .sort((a, b) => {
        const ah = a.analysis?.leadHeatScore ?? 0;
        const bh = b.analysis?.leadHeatScore ?? 0;
        if (bh !== ah) return bh - ah;
        return (b.analysis?.overallScore ?? 0) - (a.analysis?.overallScore ?? 0);
      })
      .slice(0, LIMIT);
    const ids = top.map((r) => r.id);
    await upsertPlaylist(companyId, weekStart, "best_hot_lead", ids, {
      rationale: ids.length
        ? `${ids.length} ta issiq lid bilan suhbat (heat 75+)`
        : "Bu hafta issiq lid suhbati topilmadi",
    });
    results.push({ category: "best_hot_lead", count: ids.length });
  }

  // 3. best_objection_win — objections.length > 0 va isSale=true
  {
    const rows = await prisma.audioFile.findMany({
      where: {
        companyId,
        status: "done",
        callDate: { gte: start, lt: end },
        isSale: true,
        analysis: { isNot: null },
      },
      include: {
        analysis: { select: { overallScore: true, objections: true } },
      },
    });
    const withObjections = rows.filter((r) => {
      const objs = (r.analysis?.objections as unknown[]) || [];
      return objs.length > 0;
    });
    const top = withObjections
      .sort((a, b) => (b.analysis?.overallScore ?? 0) - (a.analysis?.overallScore ?? 0))
      .slice(0, LIMIT);
    const ids = top.map((r) => r.id);
    await upsertPlaylist(companyId, weekStart, "best_objection_win", ids, {
      rationale: ids.length
        ? `${ids.length} ta e'tiroz bilan g'alaba`
        : "Bu hafta e'tiroz-g'alaba kombinatsiyasi topilmadi",
    });
    results.push({ category: "best_objection_win", count: ids.length });
  }

  // 4. open_ending_best — requiresFollowup=true va score yaxshi (>= 60)
  {
    const rows = await prisma.audioFile.findMany({
      where: {
        companyId,
        status: "done",
        callDate: { gte: start, lt: end },
        analysis: { requiresFollowup: true, overallScore: { gte: 60 } },
      },
      include: {
        analysis: { select: { overallScore: true } },
      },
    });
    const top = rows
      .sort((a, b) => (b.analysis?.overallScore ?? 0) - (a.analysis?.overallScore ?? 0))
      .slice(0, LIMIT);
    const ids = top.map((r) => r.id);
    await upsertPlaylist(companyId, weekStart, "open_ending_best", ids, {
      rationale: ids.length
        ? `${ids.length} ta follow-up kerak — lekin suhbat sifati yaxshi`
        : "Ochiq yakunlangan, lekin sifati yaxshi suhbat topilmadi",
    });
    results.push({ category: "open_ending_best", count: ids.length });
  }

  // 5. won_week — bu hafta yopilgan to'liq sotuvlar (SalesLead.isSale=true)
  {
    // SalesLead orqali — closedAt yoki paymentDate shu hafta
    const wonLeads = await prisma.salesLead.findMany({
      where: {
        companyId,
        isSale: true,
        isPartialPayment: false,
        OR: [
          { paymentDate: { gte: start, lt: end } },
          { AND: [{ paymentDate: null }, { closedAt: { gte: start, lt: end } }] },
        ],
      },
      select: { leadId: true, responsibleManagerId: true, price: true },
    });
    const leadIds = wonLeads.map((l) => l.leadId);
    // Ushbu leadlardagi audio'larni topamiz
    const wonAudios = await prisma.audioFile.findMany({
      where: {
        companyId,
        status: "done",
        leadId: { in: leadIds },
      },
      orderBy: { callDate: "desc" },
      take: LIMIT,
      include: { analysis: { select: { overallScore: true } } },
    });
    const ids = wonAudios.map((r) => r.id);
    const totalRevenue = wonLeads.reduce((sum, l) => sum + (l.price || 0), 0);
    await upsertPlaylist(companyId, weekStart, "won_week", ids, {
      rationale: `Bu hafta yutilgan: ${wonLeads.length} ta to'liq sotuv, jami ${formatSum(totalRevenue)} so'm`,
      meta: { totalDeals: wonLeads.length, totalRevenue },
    });
    results.push({ category: "won_week", count: ids.length });
  }

  // 6. lost_week — bu hafta SalesLead.isSale=false va closedAt shu hafta
  {
    const lostLeads = await prisma.salesLead.findMany({
      where: {
        companyId,
        isSale: false,
        closedAt: { gte: start, lt: end },
      },
      select: { leadId: true },
    });
    const leadIds = lostLeads.map((l) => l.leadId);
    const lostAudios = await prisma.audioFile.findMany({
      where: {
        companyId,
        status: "done",
        leadId: { in: leadIds },
        analysis: { overallScore: { lt: 60 } },
      },
      orderBy: { callDate: "desc" },
      take: LIMIT,
      include: { analysis: { select: { overallScore: true } } },
    });
    const ids = lostAudios.map((r) => r.id);
    await upsertPlaylist(companyId, weekStart, "lost_week", ids, {
      rationale: `Bu hafta yo'qotilgan: ${lostLeads.length} ta lost, ${ids.length} ta sifati past audio`,
      meta: { totalLost: lostLeads.length },
    });
    results.push({ category: "lost_week", count: ids.length });
  }

  // 7. best_seller_week — eng ko'p to'liq sotuv qilgan menejer + uning audio'lari
  let bestSellerManagerId: string | null = null;
  let bestSellerName: string | null = null;
  let bestSellerCount = 0;
  {
    // Aktiv menejerlar
    const managers = await prisma.manager.findMany({
      where: { companyId, isActive: true },
      select: { id: true, name: true },
    });
    const stats: Array<{ id: string; name: string; sales: number }> = [];
    for (const m of managers) {
      const wonRows = await prisma.salesLead.findMany({
        where: {
          companyId,
          responsibleManagerId: m.id,
          isSale: true,
          isPartialPayment: false,
          OR: [
            { paymentDate: { gte: start, lt: end } },
            { AND: [{ paymentDate: null }, { closedAt: { gte: start, lt: end } }] },
          ],
        },
        select: { leadId: true },
      });
      const uniq = new Set(wonRows.map((r) => r.leadId));
      stats.push({ id: m.id, name: m.name, sales: uniq.size });
    }
    stats.sort((a, b) => b.sales - a.sales);
    const winner = stats[0];
    if (winner && winner.sales > 0) {
      bestSellerManagerId = winner.id;
      bestSellerName = winner.name;
      bestSellerCount = winner.sales;
      const winnerAudios = await prisma.audioFile.findMany({
        where: {
          companyId,
          status: "done",
          managerId: winner.id,
          callDate: { gte: start, lt: end },
          isSale: true,
        },
        orderBy: { callDate: "desc" },
        take: LIMIT,
      });
      const ids = winnerAudios.map((r) => r.id);
      await upsertPlaylist(companyId, weekStart, "best_seller_week", ids, {
        rationale: `Eng yaxshi sotuvchi: ${winner.name} — ${winner.sales} ta to'liq sotuv`,
        meta: { managerId: winner.id, managerName: winner.name, sales: winner.sales },
      });
      results.push({ category: "best_seller_week", count: ids.length });
    } else {
      await upsertPlaylist(companyId, weekStart, "best_seller_week", [], {
        rationale: "Bu hafta hech kim to'liq sotuv qilmadi",
      });
      results.push({ category: "best_seller_week", count: 0 });
    }
  }

  // 8. weakest_seller_week — eng past performance bu hafta
  // Aktiv menejerlardan bu haftada eng kam ish qilgan / eng past audit ballga ega bo'lgan
  {
    const managers = await prisma.manager.findMany({
      where: { companyId, isActive: true },
      select: { id: true, name: true },
    });
    const stats: Array<{ id: string; name: string; avgScore: number; calls: number; sales: number }> = [];
    for (const m of managers) {
      const audios = await prisma.audioFile.findMany({
        where: {
          companyId,
          managerId: m.id,
          status: "done",
          callDate: { gte: start, lt: end },
        },
        include: { analysis: { select: { overallScore: true, judgeSkipped: true } } },
      });
      const scored = audios
        .filter((a) => a.analysis && !a.analysis.judgeSkipped)
        .map((a) => a.analysis!.overallScore);
      if (scored.length === 0) continue;
      const avg = scored.reduce((s, v) => s + v, 0) / scored.length;
      const wonRows = await prisma.salesLead.findMany({
        where: {
          companyId,
          responsibleManagerId: m.id,
          isSale: true,
          OR: [
            { paymentDate: { gte: start, lt: end } },
            { AND: [{ paymentDate: null }, { closedAt: { gte: start, lt: end } }] },
          ],
        },
        select: { leadId: true },
      });
      stats.push({
        id: m.id,
        name: m.name,
        avgScore: avg,
        calls: scored.length,
        sales: new Set(wonRows.map((r) => r.leadId)).size,
      });
    }
    // Saralash: kamida 3 ta qo'ng'iroq qilgan menejerlar orasidan eng past avg
    const candidates = stats.filter((s) => s.calls >= 3);
    candidates.sort((a, b) => a.avgScore - b.avgScore);
    const weakest = candidates[0];
    if (weakest) {
      const weakAudios = await prisma.audioFile.findMany({
        where: {
          companyId,
          managerId: weakest.id,
          status: "done",
          callDate: { gte: start, lt: end },
        },
        orderBy: { callDate: "desc" },
        take: LIMIT,
        include: { analysis: { select: { overallScore: true } } },
      });
      // Eng past balldagi audio'lar
      const ids = weakAudios
        .sort((a, b) => (a.analysis?.overallScore ?? 0) - (b.analysis?.overallScore ?? 0))
        .slice(0, LIMIT)
        .map((r) => r.id);
      await upsertPlaylist(companyId, weekStart, "weakest_seller_week", ids, {
        rationale: `Eng oxirgi avliyo: ${weakest.name} — o'rtacha ${Math.round(weakest.avgScore)}/100 (${weakest.calls} ta qo'ng'iroq, ${weakest.sales} ta sotuv)`,
        meta: {
          managerId: weakest.id,
          managerName: weakest.name,
          avgScore: Math.round(weakest.avgScore),
          calls: weakest.calls,
          sales: weakest.sales,
        },
      });
      results.push({ category: "weakest_seller_week", count: ids.length });
    } else {
      await upsertPlaylist(companyId, weekStart, "weakest_seller_week", [], {
        rationale: "Bu hafta yetarli ma'lumot yo'q (har menejerga 3+ qo'ng'iroq kerak)",
      });
      results.push({ category: "weakest_seller_week", count: 0 });
    }
  }

  // Best seller ma'lumotini awards uchun saqlash uchun qaytaramiz (ichida ishlatiladi)
  void bestSellerManagerId;
  void bestSellerName;
  void bestSellerCount;

  return results;
}

/**
 * SmartPlaylist upsert helper (companyId + weekStart + category unique).
 */
async function upsertPlaylist(
  companyId: string,
  weekStart: Date,
  category: WeeklyPlaylistCategory,
  audioIds: string[],
  extra: { rationale?: string; meta?: Record<string, unknown> } = {},
): Promise<void> {
  await prisma.smartPlaylist.upsert({
    where: {
      companyId_weekStart_category: { companyId, weekStart, category },
    },
    create: {
      companyId,
      weekStart,
      category,
      audioIds,
      rationale: extra.rationale,
      meta: extra.meta as any,
    },
    update: {
      audioIds,
      rationale: extra.rationale,
      meta: extra.meta as any,
    },
  });
}

function formatSum(n: number): string {
  if (!n) return "0";
  return Math.round(n).toLocaleString("ru-RU").replace(/ /g, " ");
}

// ════════════════════════════════════════════════════════════════════════
// EDIT-034 — Haftalik Voice Awards
// ════════════════════════════════════════════════════════════════════════

export type WeeklyAwardCategory =
  | "best_seller"      // Eng ko'p to'liq sotuv (per hafta)
  | "best_call"        // Eng yuqori audit ball audio
  | "biggest_growth"   // O'tgan haftaga nisbatan eng katta o'sish
  | "best_objection"   // E'tirozdan keyin sotuvni yopgan menejer
  | "weakest_seller";  // Eng past performance (motivatsiya uchun)

export interface WeeklyAwardDefinition {
  category: WeeklyAwardCategory;
  name: string;
  emoji: string;
  description: string;
}

export const WEEKLY_AWARD_DEFINITIONS: WeeklyAwardDefinition[] = [
  {
    category: "best_seller",
    name: "Hafta sotuvchisi",
    emoji: "🏆",
    description: "Eng ko'p to'liq sotuv qilgan menejer",
  },
  {
    category: "best_call",
    name: "Eng yaxshi suhbat",
    emoji: "🎯",
    description: "Eng yuqori audit ball audio",
  },
  {
    category: "biggest_growth",
    name: "Eng katta o'sish",
    emoji: "📈",
    description: "O'tgan haftaga nisbatan o'rtacha ball eng ko'p oshgan",
  },
  {
    category: "best_objection",
    name: "E'tirozni yenggan",
    emoji: "💪",
    description: "E'tirozdan keyin sotuvni yopgan menejer",
  },
  {
    category: "weakest_seller",
    name: "Diqqat kerak",
    emoji: "🆘",
    description: "Bu hafta eng past performance — coaching kerak",
  },
];

/**
 * Per kategoriya bitta g'olibni topadi va `WeeklyAward` jadvalida saqlaydi.
 */
export async function generateWeeklyAwards(
  companyId: string,
  weekStart: Date,
): Promise<Array<{ category: WeeklyAwardCategory; managerId: string | null; rationale: string }>> {
  const { start, end } = getWeekRange(weekStart);
  const awards: Array<{ category: WeeklyAwardCategory; managerId: string | null; rationale: string }> = [];

  const managers = await prisma.manager.findMany({
    where: { companyId, isActive: true },
    select: { id: true, name: true },
  });

  // 1. best_seller — eng ko'p to'liq sotuv
  {
    const stats: Array<{ id: string; name: string; sales: number; revenue: number }> = [];
    for (const m of managers) {
      const wonRows = await prisma.salesLead.findMany({
        where: {
          companyId,
          responsibleManagerId: m.id,
          isSale: true,
          isPartialPayment: false,
          OR: [
            { paymentDate: { gte: start, lt: end } },
            { AND: [{ paymentDate: null }, { closedAt: { gte: start, lt: end } }] },
          ],
        },
        select: { leadId: true, price: true },
      });
      const uniq = new Map<number, number>();
      for (const r of wonRows) uniq.set(r.leadId, r.price || 0);
      stats.push({
        id: m.id,
        name: m.name,
        sales: uniq.size,
        revenue: Array.from(uniq.values()).reduce((s, v) => s + v, 0),
      });
    }
    stats.sort((a, b) => b.sales - a.sales || b.revenue - a.revenue);
    const winner = stats[0];
    if (winner && winner.sales > 0) {
      const rationale = `${winner.name} — ${winner.sales} ta to'liq sotuv (${formatSum(winner.revenue)} so'm)`;
      await upsertAward(companyId, weekStart, "best_seller", {
        managerId: winner.id,
        rationale,
        meta: { sales: winner.sales, revenue: winner.revenue },
      });
      awards.push({ category: "best_seller", managerId: winner.id, rationale });
    } else {
      await upsertAward(companyId, weekStart, "best_seller", {
        managerId: null,
        rationale: "Bu hafta hech kim to'liq sotuv qilmadi",
      });
      awards.push({ category: "best_seller", managerId: null, rationale: "Bu hafta hech kim to'liq sotuv qilmadi" });
    }
  }

  // 2. best_call — eng yuqori audit ball audio (manager + audioFile)
  {
    const topAudio = await prisma.audioFile.findFirst({
      where: {
        companyId,
        status: "done",
        callDate: { gte: start, lt: end },
        managerId: { not: null },
        analysis: { is: { judgeSkipped: false } },
      },
      orderBy: { analysis: { overallScore: "desc" } },
      include: {
        manager: { select: { id: true, name: true } },
        analysis: { select: { overallScore: true } },
      },
    });
    if (topAudio && topAudio.analysis && topAudio.manager) {
      const rationale = `${topAudio.manager.name} — ${topAudio.analysis.overallScore}/100 ball`;
      await upsertAward(companyId, weekStart, "best_call", {
        managerId: topAudio.manager.id,
        audioId: topAudio.id,
        rationale,
        meta: { score: topAudio.analysis.overallScore },
      });
      awards.push({ category: "best_call", managerId: topAudio.manager.id, rationale });
    } else {
      await upsertAward(companyId, weekStart, "best_call", {
        managerId: null,
        rationale: "Bu hafta tahlil qilingan audio topilmadi",
      });
      awards.push({ category: "best_call", managerId: null, rationale: "Bu hafta tahlil qilingan audio topilmadi" });
    }
  }

  // 3. biggest_growth — bu haftaning o'rtacha balli o'tgan haftadan ko'p oshgan menejer
  {
    const prevWeekStart = new Date(weekStart);
    prevWeekStart.setDate(prevWeekStart.getDate() - 7);
    const { start: prevStart, end: prevEnd } = getWeekRange(prevWeekStart);

    const growthStats: Array<{ id: string; name: string; prev: number; curr: number; delta: number }> = [];
    for (const m of managers) {
      const prevAudios = await prisma.audioFile.findMany({
        where: {
          companyId,
          managerId: m.id,
          status: "done",
          callDate: { gte: prevStart, lt: prevEnd },
          analysis: { judgeSkipped: false },
        },
        include: { analysis: { select: { overallScore: true } } },
      });
      const currAudios = await prisma.audioFile.findMany({
        where: {
          companyId,
          managerId: m.id,
          status: "done",
          callDate: { gte: start, lt: end },
          analysis: { judgeSkipped: false },
        },
        include: { analysis: { select: { overallScore: true } } },
      });
      const prevScores = prevAudios.map((a) => a.analysis?.overallScore ?? 0).filter((s) => s > 0);
      const currScores = currAudios.map((a) => a.analysis?.overallScore ?? 0).filter((s) => s > 0);
      if (prevScores.length < 3 || currScores.length < 3) continue;
      const prev = prevScores.reduce((s, v) => s + v, 0) / prevScores.length;
      const curr = currScores.reduce((s, v) => s + v, 0) / currScores.length;
      growthStats.push({ id: m.id, name: m.name, prev, curr, delta: curr - prev });
    }
    growthStats.sort((a, b) => b.delta - a.delta);
    const winner = growthStats[0];
    if (winner && winner.delta > 0) {
      const rationale = `${winner.name} — o'tgan hafta ${Math.round(winner.prev)} → bu hafta ${Math.round(winner.curr)} (+${Math.round(winner.delta)} ball)`;
      await upsertAward(companyId, weekStart, "biggest_growth", {
        managerId: winner.id,
        rationale,
        meta: {
          prevAvg: Math.round(winner.prev),
          currAvg: Math.round(winner.curr),
          delta: Math.round(winner.delta),
        },
      });
      awards.push({ category: "biggest_growth", managerId: winner.id, rationale });
    } else {
      await upsertAward(companyId, weekStart, "biggest_growth", {
        managerId: null,
        rationale: "Bu hafta hech kimda sezilarli o'sish kuzatilmadi",
      });
      awards.push({
        category: "biggest_growth",
        managerId: null,
        rationale: "Bu hafta hech kimda sezilarli o'sish kuzatilmadi",
      });
    }
  }

  // 4. best_objection — e'tirozdan keyin sotuvni yopgan menejer (eng ko'p)
  {
    const counts: Record<string, { count: number; name: string }> = {};
    const audios = await prisma.audioFile.findMany({
      where: {
        companyId,
        status: "done",
        callDate: { gte: start, lt: end },
        isSale: true,
        managerId: { not: null },
        analysis: { isNot: null },
      },
      include: {
        manager: { select: { id: true, name: true } },
        analysis: { select: { objections: true } },
      },
    });
    for (const a of audios) {
      const objs = (a.analysis?.objections as unknown[]) || [];
      if (objs.length === 0) continue;
      if (!a.manager) continue;
      const mid = a.manager.id;
      if (!counts[mid]) counts[mid] = { count: 0, name: a.manager.name };
      counts[mid].count += 1;
    }
    const sorted = Object.entries(counts).sort((a, b) => b[1].count - a[1].count);
    const winner = sorted[0];
    if (winner && winner[1].count > 0) {
      const rationale = `${winner[1].name} — ${winner[1].count} ta e'tiroz bilan g'alaba`;
      await upsertAward(companyId, weekStart, "best_objection", {
        managerId: winner[0],
        rationale,
        meta: { count: winner[1].count },
      });
      awards.push({ category: "best_objection", managerId: winner[0], rationale });
    } else {
      await upsertAward(companyId, weekStart, "best_objection", {
        managerId: null,
        rationale: "Bu hafta e'tiroz bilan g'alaba topilmadi",
      });
      awards.push({ category: "best_objection", managerId: null, rationale: "Bu hafta e'tiroz bilan g'alaba topilmadi" });
    }
  }

  // 5. weakest_seller — eng past o'rtacha audit ball (kamida 3 audio)
  {
    const stats: Array<{ id: string; name: string; avgScore: number; calls: number }> = [];
    for (const m of managers) {
      const audios = await prisma.audioFile.findMany({
        where: {
          companyId,
          managerId: m.id,
          status: "done",
          callDate: { gte: start, lt: end },
          analysis: { judgeSkipped: false },
        },
        include: { analysis: { select: { overallScore: true } } },
      });
      const scores = audios.map((a) => a.analysis?.overallScore ?? 0).filter((s) => s > 0);
      if (scores.length < 3) continue;
      const avg = scores.reduce((s, v) => s + v, 0) / scores.length;
      stats.push({ id: m.id, name: m.name, avgScore: avg, calls: scores.length });
    }
    stats.sort((a, b) => a.avgScore - b.avgScore);
    const weakest = stats[0];
    if (weakest) {
      const rationale = `${weakest.name} — o'rtacha ${Math.round(weakest.avgScore)}/100 (${weakest.calls} ta qo'ng'iroq)`;
      await upsertAward(companyId, weekStart, "weakest_seller", {
        managerId: weakest.id,
        rationale,
        meta: { avgScore: Math.round(weakest.avgScore), calls: weakest.calls },
      });
      awards.push({ category: "weakest_seller", managerId: weakest.id, rationale });
    } else {
      await upsertAward(companyId, weekStart, "weakest_seller", {
        managerId: null,
        rationale: "Bu hafta yetarli ma'lumot yo'q (har menejerga 3+ qo'ng'iroq kerak)",
      });
      awards.push({
        category: "weakest_seller",
        managerId: null,
        rationale: "Bu hafta yetarli ma'lumot yo'q",
      });
    }
  }

  return awards;
}

/**
 * WeeklyAward upsert helper.
 */
async function upsertAward(
  companyId: string,
  weekStart: Date,
  category: WeeklyAwardCategory,
  data: {
    managerId: string | null;
    audioId?: string;
    rationale: string;
    meta?: Record<string, unknown>;
  },
): Promise<void> {
  await prisma.weeklyAward.upsert({
    where: {
      companyId_weekStart_category: { companyId, weekStart, category },
    },
    create: {
      companyId,
      weekStart,
      category,
      managerId: data.managerId,
      audioId: data.audioId,
      rationale: data.rationale,
      meta: data.meta as any,
    },
    update: {
      managerId: data.managerId,
      audioId: data.audioId,
      rationale: data.rationale,
      meta: data.meta as any,
    },
  });
}
