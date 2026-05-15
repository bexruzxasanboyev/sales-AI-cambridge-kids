// AmoCRM webhook receiver.
// AmoCRM voqea sodir bo'lganda biz tomonga POST yuboradi (form-encoded yoki JSON).
// Server IP block muhim emas — AmoCRM o'zi bizga keladi.
//
// Webhook URL format:
//   POST https://visionsalesai.asosit.uz/api/amo-webhook/:companyId
//
// Qo'llab-quvvatlanadigan eventlar:
//   - leads[add | update | status | delete]
//   - tasks[add | update | delete]
//   - note[add]                           — call note (qo'shimcha hujum keyin)
//   - account[id], account[subdomain]     — context (tasdiqlash uchun)

import { Request, Response } from "express";
import { prisma } from "../utils/prisma";
import { broadcast } from "../services/websocket";
import { pickPersonalVideo } from "../services/sale-watcher";

interface AmoLead {
  id?: number | string;
  name?: string;
  status_id?: number | string;
  old_status_id?: number | string;
  pipeline_id?: number | string;
  responsible_user_id?: number | string;
  price?: number | string;
  created_at?: number | string;
  updated_at?: number | string;
  closed_at?: number | string;
  // Manual sync from local: client info attached
  contact_phone?: string | null;
  contact_name?: string | null;
}

interface AmoTask {
  id?: number | string;
  text?: string;
  task_type_id?: number | string;
  responsible_user_id?: number | string;
  element_id?: number | string;
  entity_id?: number | string;
  element_type?: number | string;
  entity_type?: string;
  complete_till?: number | string;
  created_at?: number | string;
  updated_at?: number | string;
  status?: number | string;
  is_completed?: boolean | number | string;
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return isFinite(n) ? n : null;
};

const dateFromUnix = (v: unknown): Date | null => {
  const n = num(v);
  if (n === null || n <= 0) return null;
  return new Date(n * 1000);
};

const collectArray = <T>(input: unknown): T[] => {
  if (!input) return [];
  if (Array.isArray(input)) return input as T[];
  // form-encoded keyed by index: { "0": {...}, "1": {...} }
  if (typeof input === "object") return Object.values(input as Record<string, T>);
  return [];
};

// AmoCRM responsible_user_id → local manager.id (amo_<userId>) ga moslash.
async function resolveManagerId(
  companyId: string,
  amoUserId: number | null
): Promise<string | null> {
  if (!amoUserId) return null;
  const candidate = `amo_${amoUserId}`;
  const m = await prisma.manager.findFirst({
    where: { companyId, id: candidate },
    select: { id: true },
  });
  return m?.id || null;
}

// ─── Lead upsert ─────────────────────────────────────────────────────────
async function upsertLead(companyId: string, lead: AmoLead): Promise<void> {
  const leadId = num(lead.id);
  if (!leadId) return;

  const statusId = num(lead.status_id);
  const pipelineId = num(lead.pipeline_id);
  const amoUserId = num(lead.responsible_user_id);
  const price = num(lead.price) ?? 0;
  const createdAt = dateFromUnix(lead.created_at) || new Date();
  const closedAt = dateFromUnix(lead.closed_at);
  const isSale = statusId === 142;

  const responsibleManagerId = await resolveManagerId(companyId, amoUserId);

  // Pipeline / status name — mavjud SalesLead'dan olib qolamiz, agar yangi bo'lsa null
  const existing = await prisma.salesLead.findUnique({
    where: { companyId_leadId: { companyId, leadId } },
    select: { pipelineName: true, statusName: true, isSale: true, contactPhone: true, contactName: true, closedAt: true },
  });
  // Sotuvga o'tish (false → true) — celebration trigger
  const becameSale = isSale && existing?.isSale !== true;

  // closedAt mantiqi:
  //   - AmoCRM closed_at yuborsa — shuni yozamiz
  //   - Yubormasa va isSale=true va eski closedAt yo'q → hozirgi vaqtni qo'yamiz
  //     (shunda reyting `closedAt` filterlarida sotuv hisobga olinadi)
  //   - Boshqa hollarda — eski qiymatni saqlaymiz (undefined → o'zgarishsiz)
  const effectiveClosedAt: Date | null | undefined = closedAt
    ? closedAt
    : isSale && !existing?.closedAt
      ? new Date()
      : undefined;

  // Contact phone/name — agar payload'da bo'lsa yangilanadi, aks holda eski qiymat saqlanadi
  const contactPhone =
    typeof lead.contact_phone === "string" && lead.contact_phone
      ? lead.contact_phone
      : existing?.contactPhone || null;
  const contactName =
    typeof lead.contact_name === "string" && lead.contact_name
      ? lead.contact_name
      : existing?.contactName || null;

  await prisma.salesLead.upsert({
    where: { companyId_leadId: { companyId, leadId } },
    create: {
      companyId,
      leadId,
      pipelineId,
      pipelineName: existing?.pipelineName || null,
      statusId,
      statusName: existing?.statusName || null,
      price,
      responsibleManagerId,
      amocrmUserId: amoUserId ? String(amoUserId) : null,
      leadCreatedAt: createdAt,
      closedAt: effectiveClosedAt ?? null,
      isSale,
      contactPhone,
      contactName,
    },
    update: {
      pipelineId,
      statusId,
      price,
      responsibleManagerId,
      amocrmUserId: amoUserId ? String(amoUserId) : null,
      closedAt: effectiveClosedAt,
      isSale,
      contactPhone,
      contactName,
    },
  });

  // ── Instant celebration broadcast (false → true transition) ──
  // sale-watcher 10s polling'idan ko'ra tezroq — webhook kelgan zahoti push qilinadi.
  if (becameSale && responsibleManagerId) {
    try {
      const mgr = await prisma.manager.findUnique({
        where: { id: responsibleManagerId },
        select: { name: true },
      });
      const videoUrl = await pickPersonalVideo(responsibleManagerId);
      broadcast({
        type: "sale",
        companyId,
        managerId: responsibleManagerId,
        managerName: mgr?.name ?? "Menejer",
        videoUrl,
      });
      // Reyting refresh qilish uchun — barcha clientlar leaderboard qayta yuklasin
      broadcast({ type: "refresh", companyId });
    } catch (e) {
      console.error("[amo-webhook] sale broadcast error:", (e as Error).message);
    }
  }
}

async function deleteLead(companyId: string, leadId: number): Promise<void> {
  await prisma.salesLead.deleteMany({ where: { companyId, leadId } }).catch(() => {});
}

// ─── Task upsert ─────────────────────────────────────────────────────────
async function upsertTask(companyId: string, task: AmoTask): Promise<void> {
  const taskId = num(task.id);
  if (!taskId) return;

  const amoUserId = num(task.responsible_user_id);
  const responsibleManagerId = await resolveManagerId(companyId, amoUserId);
  const entityId =
    num(task.element_id) ?? num(task.entity_id) ?? null;
  const entityTypeRaw = task.element_type || task.entity_type;
  const entityType =
    entityTypeRaw === 1 || entityTypeRaw === "1" || entityTypeRaw === "contacts"
      ? "contacts"
      : entityTypeRaw === 2 || entityTypeRaw === "2" || entityTypeRaw === "leads"
        ? "leads"
        : entityTypeRaw === 3 || entityTypeRaw === "3" || entityTypeRaw === "companies"
          ? "companies"
          : (typeof entityTypeRaw === "string" ? entityTypeRaw : null);

  const completeTill = dateFromUnix(task.complete_till);
  const createdAt = dateFromUnix(task.created_at) || new Date();
  const updatedAt = dateFromUnix(task.updated_at) || createdAt;
  const isCompleted =
    task.is_completed === true ||
    task.is_completed === 1 ||
    task.is_completed === "1" ||
    task.status === 4 ||
    task.status === "4";

  await prisma.amoTask.upsert({
    where: { companyId_taskId: { companyId, taskId } },
    create: {
      companyId,
      taskId,
      text: typeof task.text === "string" ? task.text : null,
      taskTypeId: num(task.task_type_id),
      responsibleUserId: amoUserId ? String(amoUserId) : null,
      responsibleManagerId,
      entityId,
      entityType,
      completeTill,
      isCompleted,
      createdAt,
      updatedAt,
    },
    update: {
      text: typeof task.text === "string" ? task.text : undefined,
      responsibleUserId: amoUserId ? String(amoUserId) : null,
      responsibleManagerId,
      entityId,
      entityType,
      completeTill,
      isCompleted,
      updatedAt,
    },
  });
}

async function deleteTask(companyId: string, taskId: number): Promise<void> {
  await prisma.amoTask.deleteMany({ where: { companyId, taskId } }).catch(() => {});
}

// ─── Webhook handler ─────────────────────────────────────────────────────
export async function handleAmoWebhook(req: Request, res: Response): Promise<void> {
  const companyId = req.params.companyId;
  if (!companyId) {
    res.status(400).json({ ok: false, error: "companyId yo'q" });
    return;
  }
  const cred = await prisma.amoCredential.findUnique({
    where: { companyId },
    select: { id: true },
  });
  if (!cred) {
    res.status(404).json({ ok: false, error: "AmoCredential topilmadi" });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const stats = { leadsAdd: 0, leadsUpdate: 0, leadsDelete: 0, tasksAdd: 0, tasksUpdate: 0, tasksDelete: 0 };

  try {
    // Leads
    const leads = (body.leads || {}) as Record<string, unknown>;
    for (const l of collectArray<AmoLead>(leads.add)) {
      await upsertLead(companyId, l);
      stats.leadsAdd += 1;
    }
    for (const l of collectArray<AmoLead>(leads.update)) {
      await upsertLead(companyId, l);
      stats.leadsUpdate += 1;
    }
    for (const l of collectArray<AmoLead>(leads.status)) {
      await upsertLead(companyId, l);
      stats.leadsUpdate += 1;
    }
    for (const l of collectArray<AmoLead>(leads.delete)) {
      const id = num(l.id);
      if (id) {
        await deleteLead(companyId, id);
        stats.leadsDelete += 1;
      }
    }

    // Tasks
    const tasks = (body.tasks || {}) as Record<string, unknown>;
    for (const t of collectArray<AmoTask>(tasks.add)) {
      await upsertTask(companyId, t);
      stats.tasksAdd += 1;
    }
    for (const t of collectArray<AmoTask>(tasks.update)) {
      await upsertTask(companyId, t);
      stats.tasksUpdate += 1;
    }
    for (const t of collectArray<AmoTask>(tasks.delete)) {
      const id = num(t.id);
      if (id) {
        await deleteTask(companyId, id);
        stats.tasksDelete += 1;
      }
    }

    // Real-time push: har qanday lead/task o'zgarishida frontend reyting/sales sahifalarini refresh qilsin.
    const totalChanges =
      stats.leadsAdd + stats.leadsUpdate + stats.leadsDelete +
      stats.tasksAdd + stats.tasksUpdate + stats.tasksDelete;
    if (totalChanges > 0) {
      try {
        broadcast({ type: "refresh", companyId });
      } catch (e) {
        console.error("[AmoWebhook] refresh broadcast error:", (e as Error).message);
      }
    }

    console.log("[AmoWebhook]", companyId, JSON.stringify(stats));
    res.json({ ok: true, stats });
  } catch (err) {
    console.error("[AmoWebhook] error:", (err as Error).message);
    res.json({ ok: true, error: (err as Error).message });
  }
}
