// SalesLead jadvalini AmoCRM'dan sinxronlash.
// Oxirgi 3 oy davomida yaratilgan yoki yopilgan lidlarni upsert qiladi.

import axios from "axios";
import { prisma } from "../utils/prisma";

const ALLOWED_PIPELINES = [9714418, 10084494, 10552282, 10648034, 10801830];

async function fetchLeadsFiltered(
  domain: string,
  token: string,
  pipelineId: number,
  filterField: "created_at" | "closed_at",
  fromTs: number,
  toTs: number
): Promise<any[]> {
  // AmoCRM default sort — id asc (oldest first). Katta pipeline'larda (50K+ lid)
  // eski limit (100 sahifa = 25K) so'nggi aprel 2026 lidlarini kesib tashlagan.
  // Limit olib tashlandi — API "next" linki yo'qolguncha yoki bo'sh sahifa kelguncha
  // davom etadi. Amaliy maksimumni 2000 sahifa (500K lid) qilib belgilaymiz —
  // cheksiz halqani oldini olish uchun.
  let leads: any[] = [];
  let page = 1;
  while (page <= 2000) {
    const url = `https://${domain}/api/v4/leads?with=tags,custom_fields_values&filter[pipeline_id]=${pipelineId}&filter[${filterField}][from]=${fromTs}&filter[${filterField}][to]=${toTs}&limit=250&page=${page}`;
    const resp = await axios.get(url, {
      headers: { Authorization: `Bearer ${token}` },
      validateStatus: (s) => s < 500,
    });
    if (resp.status === 204 || !resp.data?._embedded?.leads?.length) break;
    leads = leads.concat(resp.data._embedded.leads);
    if (!resp.data._links?.next) break;
    page += 1;
  }
  return leads;
}

async function getPipelineStatusMaps(domain: string, token: string) {
  const resp = await axios.get(`https://${domain}/api/v4/leads/pipelines`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const pipelineMap = new Map<number, string>();
  const statusMap = new Map<string, string>();
  for (const pipe of (resp.data as any)._embedded.pipelines) {
    pipelineMap.set(pipe.id, pipe.name);
    for (const st of pipe._embedded.statuses || []) {
      statusMap.set(`${pipe.id}_${st.id}`, st.name);
      statusMap.set(`${st.id}`, st.name);
    }
  }
  return { pipelineMap, statusMap };
}

async function getManagerMap(companyId: string): Promise<Map<string, string>> {
  const managers = await prisma.manager.findMany({
    where: { companyId },
    select: { id: true },
  });
  const map = new Map<string, string>();
  for (const m of managers) {
    const amoUserId = m.id.replace("amo_", "");
    map.set(amoUserId, m.id);
  }
  return map;
}

export async function syncSalesLeadsForCompany(
  companyId: string,
  monthsBack = 3
): Promise<{ upserted: number; total: number }> {
  const cred = await prisma.amoCredential.findUnique({ where: { companyId } });
  if (!cred) return { upserted: 0, total: 0 };

  // Company.salePaymentFieldId — "Дата платежа" kabi custom field ID. Agar set bo'lsa,
  // shu fielddan paymentDate olinadi. Set bo'lmasa — null saqlanadi.
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { salePaymentFieldId: true },
  });
  const payFieldId = company?.salePaymentFieldId || null;

  const now = new Date();
  const start = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth() - monthsBack,
      now.getUTCDate(),
      -5,
      0,
      0
    )
  );
  const fromTs = Math.floor(start.getTime() / 1000);
  const toTs = Math.floor(Date.now() / 1000);

  const { pipelineMap, statusMap } = await getPipelineStatusMaps(
    cred.domain,
    cred.accessToken
  );
  const mgrMap = await getManagerMap(companyId);

  // AmoCRM API pagination'ning yashirin limiti bor (~10000 item per query).
  // Katta pipeline'larda (Воронка — yilda 50K+ lid) eng so'nggi lidlar
  // olinmaydi. Yechim — davrni oyma-oy bo'lib, har bir oy uchun alohida
  // so'rov yuborish. Har oyda ~5K lid bo'lishi mumkin, limit doirasida qoladi.
  const CHUNK_DAYS = 30;
  const all = new Map<number, any>();
  for (const pid of ALLOWED_PIPELINES) {
    for (let chunkFrom = fromTs; chunkFrom < toTs; chunkFrom += CHUNK_DAYS * 86400) {
      const chunkTo = Math.min(chunkFrom + CHUNK_DAYS * 86400 - 1, toTs);
      const created = await fetchLeadsFiltered(
        cred.domain,
        cred.accessToken,
        pid,
        "created_at",
        chunkFrom,
        chunkTo
      );
      const closed = await fetchLeadsFiltered(
        cred.domain,
        cred.accessToken,
        pid,
        "closed_at",
        chunkFrom,
        chunkTo
      );
      for (const l of [...created, ...closed]) all.set(l.id, l);
    }
  }

  let upserted = 0;
  for (const [leadId, l] of all) {
    const statusName =
      statusMap.get(`${l.pipeline_id}_${l.status_id}`) ||
      statusMap.get(`${l.status_id}`) ||
      null;
    const _sn = (statusName || "").toLowerCase();
    const isSale =
      l.status_id === 142 ||
      _sn.includes("оплат") ||
      _sn.includes("to'lov") ||
      _sn.includes("tolov");
    const amoUserId = l.responsible_user_id ? String(l.responsible_user_id) : null;
    const responsibleManagerId = amoUserId ? mgrMap.get(amoUserId) || null : null;
    const tagNames: string[] = (l._embedded?.tags || [])
      .map((t: any) => t?.name)
      .filter((n: any): n is string => typeof n === "string" && n.trim() !== "");
    const leadTags = tagNames.length > 0 ? tagNames.join(", ") : null;

    // Дата платежа — company.salePaymentFieldId bo'lsa, shu fielddan Unix timestamp olinadi.
    // AmoCRM date custom field qiymatini string sifatida ham, number sifatida ham
    // qaytarishi mumkin (field type'iga qarab). Number(v) ikkala holatni ham qoplaydi.
    let paymentDate: Date | null = null;
    if (payFieldId) {
      const cf = (l.custom_fields_values || []).find(
        (c: any) => c?.field_id === payFieldId
      );
      const rawVal = cf?.values?.[0]?.value;
      if (rawVal != null && rawVal !== "") {
        const n = Number(rawVal);
        if (Number.isFinite(n) && n > 0) {
          paymentDate = new Date(n * 1000);
        }
      }
    }

    await prisma.salesLead.upsert({
      where: { companyId_leadId: { companyId, leadId } },
      create: {
        companyId,
        leadId,
        pipelineId: l.pipeline_id || null,
        pipelineName: pipelineMap.get(l.pipeline_id) || null,
        statusId: l.status_id || null,
        statusName,
        price: l.price || 0,
        responsibleManagerId,
        amocrmUserId: amoUserId,
        leadCreatedAt: new Date(l.created_at * 1000),
        closedAt: l.closed_at ? new Date(l.closed_at * 1000) : null,
        isSale,
        leadTags,
        paymentDate,
      },
      update: {
        pipelineId: l.pipeline_id || null,
        pipelineName: pipelineMap.get(l.pipeline_id) || null,
        statusId: l.status_id || null,
        statusName,
        price: l.price || 0,
        responsibleManagerId,
        amocrmUserId: amoUserId,
        leadCreatedAt: new Date(l.created_at * 1000),
        closedAt: l.closed_at ? new Date(l.closed_at * 1000) : null,
        isSale,
        leadTags,
        paymentDate,
      },
    });
    upserted += 1;
  }

  // 3 oydan eski SalesLead'larni o'chirib tashlash (scope tashqari)
  await prisma.salesLead.deleteMany({
    where: {
      companyId,
      leadCreatedAt: { lt: start },
      closedAt: null,
    },
  });

  // Real-time push: scheduler/manual sync tugagach frontend reyting/sales sahifalari refresh.
  if (upserted > 0) {
    try {
      const { broadcast } = await import("./websocket");
      broadcast({ type: "refresh", companyId });
    } catch (e) {
      console.error("[SalesLeadsSync] broadcast error:", (e as Error).message);
    }
  }

  return { upserted, total: all.size };
}

export async function syncAllCompaniesSalesLeads(monthsBack = 6): Promise<void> {
  const companies = await prisma.company.findMany({
    where: { isActive: true, amocrm: { isNot: null } },
    select: { id: true, name: true },
  });
  for (const c of companies) {
    try {
      const res = await syncSalesLeadsForCompany(c.id, monthsBack);
      console.log(`[SalesLeadsSync] ${c.name}: ${res.upserted} upserted`);
    } catch (err) {
      console.error(`[SalesLeadsSync] ${c.name}:`, err);
    }
  }
}
