/**
 * Follow-up Tracker (B2-2)
 *
 * Har kuni tekshiradi — "o'ylayman / yaqinlarim bilan maslahatlashaman" degan mijozlarga
 * menejer vaqtida qaytib qo'ng'iroq qildimi.
 *
 * Agar:
 *  - Analysis.requiresFollowup = true
 *  - Analysis.followupCompleted = false
 *  - followupDeadline o'tgan
 *  → menejerga Telegram alert yuboriladi
 */

import { prisma } from "../utils/prisma";

export interface OverdueFollowup {
  audioFileId: string;
  leadId: number | null;
  clientPhone: string | null;
  managerId: string | null;
  managerName: string | null;
  managerTelegramId: string | null;
  followupReason: string | null;
  followupPhrase: string | null;
  followupDeadline: Date | null;
  daysOverdue: number;
  lastCallSummary: string | null;
  callDate: Date | null;
}

/**
 * Bitta kompaniya uchun overdue (vaqti o'tgan) follow-uplarni topish.
 */
export async function getOverdueFollowups(companyId: string): Promise<OverdueFollowup[]> {
  const now = new Date();

  const rows = await prisma.analysis.findMany({
    where: {
      requiresFollowup: true,
      followupCompleted: false,
      followupDeadline: { lt: now },
      audioFile: {
        companyId,
        // Agar mijoz keyinchalik sotib olgan bo'lsa — ehtiyoj yo'q
        isSale: false,
      },
    },
    include: {
      audioFile: {
        select: {
          id: true,
          leadId: true,
          phoneNumber: true,
          managerId: true,
          callDate: true,
          manager: { select: { name: true, telegramId: true, isActive: true } },
        },
      },
    },
    orderBy: { followupDeadline: "asc" },
  });

  // Faqat aktiv menejerlar + per-lead deduplikatsiya
  // (bir lead uchun bir nechta overdue analysis bo'lsa — eng oxirgisini oldim)
  const byLead: Record<string, OverdueFollowup> = {};

  for (const r of rows) {
    const af = r.audioFile;
    if (!af || !af.manager?.isActive) continue;

    const leadKey = af.leadId ? `lead_${af.leadId}` : `audio_${af.id}`;
    const daysOverdue = r.followupDeadline
      ? Math.floor((now.getTime() - r.followupDeadline.getTime()) / (1000 * 60 * 60 * 24))
      : 0;

    const row: OverdueFollowup = {
      audioFileId: af.id,
      leadId: af.leadId,
      clientPhone: af.phoneNumber,
      managerId: af.managerId,
      managerName: af.manager?.name || null,
      managerTelegramId: af.manager?.telegramId || null,
      followupReason: r.followupReason,
      followupPhrase: r.followupPhrase,
      followupDeadline: r.followupDeadline,
      daysOverdue,
      lastCallSummary: r.summary?.slice(0, 200) || null,
      callDate: af.callDate,
    };

    // Eng oxirgisini saqlash
    const existing = byLead[leadKey];
    if (!existing || (row.callDate && existing.callDate && row.callDate > existing.callDate)) {
      byLead[leadKey] = row;
    }
  }

  return Object.values(byLead);
}

/**
 * Menejer ID bo'yicha overdue follow-uplar (per-manager filter).
 */
export async function getManagerOverdueFollowups(
  managerId: string
): Promise<OverdueFollowup[]> {
  const manager = await prisma.manager.findUnique({
    where: { id: managerId },
    select: { companyId: true },
  });
  if (!manager) return [];

  const all = await getOverdueFollowups(manager.companyId);
  return all.filter((f) => f.managerId === managerId);
}

/**
 * Reason uchun o'qish uchun mos matn.
 */
export function followupReasonLabel(reason: string | null): string {
  switch (reason) {
    case "thinking": return "O'ylayman dedi";
    case "family_consultation": return "Yaqinlari bilan maslahat";
    case "price": return "Narx haqida o'ylash";
    case "timing": return "Keyinroq qaytadan";
    case "other": return "Boshqa sabab";
    default: return "Follow-up kerak";
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// EDIT-028 — Followup tasklar ro'yxati (admin va menejer uchun)
//
// "Ishlanayotgan 1353 lid" — kim qachon qayta qo'ng'iroq qilishi kerak.
// Sortable by:
//  - dueDate (default — yaqinrog'i birinchi)
//  - daysOverdue (vaqti o'tgan)
//  - leadHeatScore (yuqori — birinchi)
// ─────────────────────────────────────────────────────────────────────────────

export interface FollowupTask {
  audioFileId: string;
  leadId: number | null;
  clientPhone: string | null;
  managerId: string | null;
  managerName: string | null;
  pipelineName: string | null;
  sourceId: string | null;
  sourceName: string | null;
  followupReason: string | null;
  followupReasonLabel: string;
  followupPhrase: string | null;
  followupDeadline: string | null;
  daysUntilDue: number; // > 0 = kelajakda, < 0 = kechikkan
  isOverdue: boolean;
  callDate: string | null;
  leadHeatScore: number | null;
  priority: "high" | "medium" | "low";
}

interface GetFollowupTasksOptions {
  companyId: string;
  managerId?: string;        // Faqat shu menejer (sotuvchi uchun)
  pipelineName?: string;     // Voronka filter
  status?: "all" | "overdue" | "today" | "upcoming";
  sortBy?: "dueDate" | "daysOverdue" | "leadHeatScore";
  limit?: number;
}

function computePriority(
  daysUntilDue: number,
  leadHeatScore: number | null,
): "high" | "medium" | "low" {
  // Vaqti o'tgan + issiq lid = high
  if (daysUntilDue < 0 && (leadHeatScore || 0) >= 60) return "high";
  // Bugun yoki ertaga + iliq+ = high
  if (daysUntilDue <= 1 && (leadHeatScore || 0) >= 50) return "high";
  // Sovuq lid yoki uzoq muddat = low
  if ((leadHeatScore || 0) < 30 && daysUntilDue > 3) return "low";
  return "medium";
}

export async function getFollowupTasks(
  opts: GetFollowupTasksOptions,
): Promise<{ tasks: FollowupTask[]; total: number; overdue: number; today: number }> {
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );
  const endOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999,
  );

  const where: Record<string, unknown> = {
    requiresFollowup: true,
    followupCompleted: false,
    audioFile: {
      companyId: opts.companyId,
      isSale: false,
      ...(opts.pipelineName ? { pipelineName: opts.pipelineName } : {}),
      ...(opts.managerId ? { managerId: opts.managerId } : {}),
    },
  };

  const rows = await prisma.analysis.findMany({
    where,
    include: {
      audioFile: {
        select: {
          id: true,
          leadId: true,
          phoneNumber: true,
          managerId: true,
          pipelineName: true,
          sourceId: true,
          sourceName: true,
          callDate: true,
          manager: { select: { name: true, isActive: true } },
        },
      },
    },
    orderBy: { followupDeadline: "asc" },
  });

  // Per-lead deduplikatsiya — eng oxirgi qo'ng'iroq
  const byLead: Record<string, FollowupTask> = {};
  for (const r of rows) {
    const af = r.audioFile;
    if (!af || !af.manager?.isActive) continue;

    const leadKey = af.leadId ? `lead_${af.leadId}` : `audio_${af.id}`;

    const due = r.followupDeadline;
    const daysUntilDue = due
      ? Math.floor((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
      : 0;
    const isOverdue = due ? due < now : false;

    const task: FollowupTask = {
      audioFileId: af.id,
      leadId: af.leadId,
      clientPhone: af.phoneNumber,
      managerId: af.managerId,
      managerName: af.manager?.name || null,
      pipelineName: af.pipelineName,
      sourceId: af.sourceId,
      sourceName: af.sourceName,
      followupReason: r.followupReason,
      followupReasonLabel: followupReasonLabel(r.followupReason),
      followupPhrase: r.followupPhrase,
      followupDeadline: due?.toISOString() || null,
      daysUntilDue,
      isOverdue,
      callDate: af.callDate?.toISOString() || null,
      leadHeatScore: r.leadHeatScore,
      priority: computePriority(daysUntilDue, r.leadHeatScore),
    };

    const existing = byLead[leadKey];
    if (
      !existing ||
      (task.callDate && existing.callDate && task.callDate > existing.callDate)
    ) {
      byLead[leadKey] = task;
    }
  }

  let tasks = Object.values(byLead);

  // Status filter
  if (opts.status === "overdue") {
    tasks = tasks.filter((t) => t.isOverdue);
  } else if (opts.status === "today") {
    tasks = tasks.filter((t) => {
      if (!t.followupDeadline) return false;
      const d = new Date(t.followupDeadline);
      return d >= startOfToday && d <= endOfToday;
    });
  } else if (opts.status === "upcoming") {
    tasks = tasks.filter((t) => !t.isOverdue);
  }

  // Sortable
  const sortBy = opts.sortBy || "dueDate";
  tasks.sort((a, b) => {
    if (sortBy === "leadHeatScore") {
      return (b.leadHeatScore || 0) - (a.leadHeatScore || 0);
    }
    if (sortBy === "daysOverdue") {
      return a.daysUntilDue - b.daysUntilDue; // ortish (eng kechikkan birinchi)
    }
    // dueDate
    const aT = a.followupDeadline ? new Date(a.followupDeadline).getTime() : Infinity;
    const bT = b.followupDeadline ? new Date(b.followupDeadline).getTime() : Infinity;
    return aT - bT;
  });

  const overdueCount = tasks.filter((t) => t.isOverdue).length;
  const todayCount = tasks.filter((t) => {
    if (!t.followupDeadline) return false;
    const d = new Date(t.followupDeadline);
    return d >= startOfToday && d <= endOfToday;
  }).length;

  const total = tasks.length;
  if (opts.limit) tasks = tasks.slice(0, opts.limit);

  return { tasks, total, overdue: overdueCount, today: todayCount };
}
