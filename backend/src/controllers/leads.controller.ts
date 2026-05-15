/**
 * Lead-level endpoints:
 *   GET /api/leads/:leadId/journey  — full journey timeline + AI summary
 *   GET /api/leads/search?phone=... — find leads by phone
 */

import { Request, Response } from "express";
import { success, error } from "../utils/response";
import { prisma } from "../utils/prisma";
import { getLeadJourney } from "../services/lead-journey";

export const getJourney = async (req: Request, res: Response) => {
  const companyId = req.companyId;
  if (!companyId) {
    error(res, "Kompaniya aniqlanmadi", 401);
    return;
  }

  const leadId = parseInt(req.params.leadId);
  if (isNaN(leadId)) {
    error(res, "leadId noto'g'ri", 400);
    return;
  }

  const journey = await getLeadJourney(companyId, leadId);
  if (!journey) {
    error(res, "Lead topilmadi yoki qo'ng'iroqlar yo'q", 404);
    return;
  }

  success(res, journey);
};

export const searchLeads = async (req: Request, res: Response) => {
  const companyId = req.companyId;
  if (!companyId) {
    error(res, "Kompaniya aniqlanmadi", 401);
    return;
  }

  const phone = (req.query.phone as string || "").trim();
  const query = (req.query.q as string || "").trim();

  if (!phone && !query) {
    error(res, "phone yoki q parametri kerak", 400);
    return;
  }

  const leads = await prisma.audioFile.findMany({
    where: {
      companyId,
      leadId: { not: null },
      ...(phone ? { phoneNumber: { contains: phone } } : {}),
    },
    select: {
      leadId: true,
      phoneNumber: true,
      statusName: true,
      pipelineName: true,
      manager: { select: { name: true } },
      callDate: true,
      isSale: true,
    },
    orderBy: { callDate: "desc" },
    take: 50,
    distinct: ["leadId"],
  });

  success(res, {
    count: leads.length,
    leads: leads.map((l) => ({
      leadId: l.leadId,
      phoneNumber: l.phoneNumber,
      statusName: l.statusName,
      pipelineName: l.pipelineName,
      managerName: l.manager?.name || null,
      lastCallAt: l.callDate?.toISOString() || null,
      isSale: l.isSale,
    })),
  });
};

// ─────────────────────────────────────────────────────────────────────────────
// EDIT-032 — Qo'lda lead re-assignment (admin/ROP uchun)
//
// POST /api/leads/:leadId/reassign
// Body: { managerId, pipelineId?, pipelineName?, reason?, note? }
//
// 1) Eng oxirgi aktiv LeadAssignment'ni "transferred" qilib yopadi
// 2) Yangi LeadAssignment yaratadi
// 3) Tarix saqlanadi (Madina misol — akkaunt ko'chirilsa ham ma'lumot yo'qolmaydi)
// ─────────────────────────────────────────────────────────────────────────────
export const reassignLead = async (req: Request, res: Response) => {
  const companyId = req.companyId;
  if (!companyId) {
    error(res, "Kompaniya aniqlanmadi", 401);
    return;
  }
  if (req.userRole === "manager") {
    error(res, "Faqat admin/ROP qayta tayinlay oladi", 403);
    return;
  }

  const leadId = req.params.leadId;
  const body = req.body as {
    managerId: string;
    pipelineId?: number;
    pipelineName?: string;
    reason?: string;
    note?: string;
  };

  if (!body?.managerId) {
    error(res, "managerId majburiy", 400);
    return;
  }

  // Yangi menejer aktiv ekanini tekshirish
  const newManager = await prisma.manager.findFirst({
    where: { id: body.managerId, companyId },
    select: { id: true, name: true, isActive: true },
  });
  if (!newManager) {
    error(res, "Menejer topilmadi", 404);
    return;
  }

  // 1) Aktiv assignment (eng oxirgi, unassignedAt = null) topish
  const active = await prisma.leadAssignment.findFirst({
    where: {
      companyId,
      OR: [{ leadId }, { salesLeadId: leadId }],
      unassignedAt: null,
    },
    orderBy: { assignedAt: "desc" },
  });

  const now = new Date();
  if (active) {
    await prisma.leadAssignment.update({
      where: { id: active.id },
      data: {
        unassignedAt: now,
        resultStatus: "transferred",
      },
    });
  }

  const created = await prisma.leadAssignment.create({
    data: {
      leadId,
      salesLeadId: leadId, // ham AmoCRM ham Bitrix uchun bir xil ID kelishi mumkin
      managerId: body.managerId,
      pipelineId: body.pipelineId ?? null,
      pipelineName: body.pipelineName ?? null,
      reason: body.reason ?? "Manual",
      resultStatus: "in_progress",
      note: body.note ?? null,
      companyId,
    },
    include: { manager: { select: { id: true, name: true } } },
  });

  success(res, {
    id: created.id,
    leadId: created.leadId,
    managerId: created.managerId,
    managerName: created.manager?.name,
    pipelineId: created.pipelineId,
    pipelineName: created.pipelineName,
    assignedAt: created.assignedAt.toISOString(),
    reason: created.reason,
    resultStatus: created.resultStatus,
  });
};
