import cron from "node-cron";
import { prisma } from "../utils/prisma";
import { sendDailySummary, sendAnalysisResult, sendAdminDailyReport, sendRopDailyReport, sendWeeklyFunnelAlert, sendManagerFollowupAlert, sendManagerDailyDigest } from "./telegram";
import { syncCalls } from "./amocrm-sync";
import { makeRequest, refreshToken } from "./amocrm";
import { runBatchBackfill } from "./batch-backfill";
import { buildRopReport, buildAdminReport } from "./daily-report";
import { refreshAllCompanyPlaybooks } from "./top-performer";
import { getOverdueFollowups, followupReasonLabel } from "./followup-tracker";
import { refreshAllObjectionLibraries } from "./objection-library";
import { syncAllCompaniesSalesLeads } from "./sales-leads-sync";
// Vision: bitrix-sync import olib tashlandi — AmoCRM ishlatadi
import { prewarmClientInsights } from "../controllers/clients.controller";
// EDIT-006/007/008/009 — Telegram avtomat hisobotlar (20:10 Toshkent)
import {
  sendUmumiyReport,
  sendPerSalesmanReport,
  sendAuditReport,
  send9DaySummary,
} from "./daily-reports";
// EDIT-014 — Jarima (kech qolish/kelmaslik) hisoblovchi (20:30 Toshkent)
import { calculateDailyPenalties } from "./jarima-calculator";
// EDIT-033/034 — Haftalik Smart Playlists + Voice Awards (yakshanba 22:00 Toshkent)
import {
  generateWeeklyPlaylists,
  generateWeeklyAwards,
  getWeekStart,
} from "./smart-playlists";
import { sendWeeklyAwards } from "./weekly-reports";

export const initScheduler = (): void => {
  // Vision loyihasi AmoCRM ishlatadi — Bitrix incremental sync o'chirilgan
  // AmoCRM sync boshqa joyda (scripts/sync-*.js yoki daily cron orqali)

  // Mijozlar portreti AI narrative — startda va har 6 soatda pre-warm
  // (Frontend'da Mijozlar sahifasi tez ochilishi uchun)
  setTimeout(() => {
    prewarmClientInsights().catch((err) => console.error("[prewarm start] ", err));
  }, 10000); // 10s keyin server to'la tayyor bo'lgach
  cron.schedule("0 */6 * * *", async () => {
    console.log("[Scheduler] Client insights prewarm...");
    await prewarmClientInsights();
  });
  console.log("[Scheduler] Client insights prewarm: har 6 soatda");

  // Dev rejimda qolgan cron'larni (AI analyze, reportlar) to'xtatish:
  // SKIP_CRON=true .env ga qo'shing
  if (process.env.SKIP_CRON === "true") {
    console.log("[Scheduler] SKIP_CRON=true — auto-analiz o'chirilgan (dev rejim)");
    return;
  }

  // Har kuni 20:00 da: 1) pending audio fayllarni tahlil qilish, 2) kunlik xulosa yuborish
  cron.schedule("0 20 * * *", async () => {
    console.log("[Scheduler] Running daily analysis + summary job...");

    try {
      const companies = await prisma.company.findMany();

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      for (const company of companies) {
        try {
          // 1. Bugungi pending audio fayllar — Vertex AI batch orqali tahlil
          // (online Gemini taqiqlangan — qimmat va batch infrastructure mavjud).
          const pendingCount = await prisma.audioFile.count({
            where: {
              companyId: company.id,
              status: "pending",
              createdAt: { gte: today },
            },
          });

          if (pendingCount > 0) {
            console.log(`[Scheduler] ${pendingCount} pending audio for ${company.id} → batch`);
            try {
              await runBatchBackfill(company.id);
            } catch (batchErr) {
              console.error(`[Scheduler] Batch error for ${company.id}:`, (batchErr as Error).message?.substring(0, 200));
            }
          }

          // 2. Kunlik xulosa (telegram)
          if (!company.dailySummaryEnabled || !company.telegramId) continue;

          const doneFiles = await prisma.audioFile.findMany({
            where: {
              companyId: company.id,
              status: "done",
              createdAt: { gte: today },
            },
            include: {
              analysis: { select: { overallScore: true } },
              manager: { select: { name: true } },
            },
          });

          if (doneFiles.length === 0) continue;

          const scores = doneFiles.map((f) => f.analysis?.overallScore || 0);
          const avgScore = Math.round(
            scores.reduce((a, b) => a + b, 0) / scores.length
          );

          let topManager = "—";
          let topScore = 0;
          for (const file of doneFiles) {
            const score = file.analysis?.overallScore || 0;
            if (score > topScore) {
              topScore = score;
              topManager = file.manager?.name || "Noma'lum";
            }
          }

          const yesterday = new Date(today);
          yesterday.setDate(yesterday.getDate() - 1);
          const yesterdayFiles = await prisma.audioFile.findMany({
            where: {
              companyId: company.id,
              status: "done",
              createdAt: { gte: yesterday, lt: today },
            },
            include: { analysis: { select: { overallScore: true } } },
          });

          const yesterdayScores = yesterdayFiles.map((f) => f.analysis?.overallScore || 0);
          const yesterdayAvg = yesterdayScores.length > 0
            ? yesterdayScores.reduce((a, b) => a + b, 0) / yesterdayScores.length
            : 0;
          const growth = yesterdayAvg > 0
            ? Math.round(((avgScore - yesterdayAvg) / yesterdayAvg) * 100)
            : 0;

          await sendDailySummary(company.telegramId, {
            date: today.toISOString().split("T")[0],
            total: doneFiles.length,
            avg: avgScore,
            topManager,
            topScore,
            growth,
          });

          // 3. Kengaytirilgan admin hisoboti (jamoa + zaif ko'nikmalar)
          try {
            const adminReport = await buildAdminReport(company.id);
            if (adminReport && adminReport.totalCalls > 0) {
              await sendAdminDailyReport(company.telegramId, adminReport);
            }
          } catch (adminErr) {
            console.error(`[Scheduler] Admin report error for ${company.id}:`, adminErr);
          }

          // 4. ROP'larga batafsil hisobot (jamoa + zaif ko'nikma + kitob + resurslar)
          try {
            const rops = await prisma.manager.findMany({
              where: {
                companyId: company.id,
                role: "rop",
                isActive: true,
                telegramId: { not: null },
              },
              select: { id: true, name: true, telegramId: true },
            });

            if (rops.length > 0) {
              const ropReport = await buildRopReport(company.id);
              if (ropReport) {
                for (const rop of rops) {
                  if (!rop.telegramId) continue;
                  try {
                    await sendRopDailyReport(rop.telegramId, ropReport);
                    console.log(`[Scheduler] ROP report sent to ${rop.name}`);
                  } catch (ropErr) {
                    console.error(`[Scheduler] ROP send error ${rop.name}:`, ropErr);
                  }
                }
              }
            }
          } catch (ropErr) {
            console.error(`[Scheduler] ROP report error for ${company.id}:`, ropErr);
          }
        } catch (companyErr) {
          console.error(`[Scheduler] Error for company ${company.id}:`, companyErr);
        }
      }

      console.log("[Scheduler] Daily job completed");
    } catch (err) {
      console.error("[Scheduler] Cron error:", err);
    }
  });

  console.log("[Scheduler] Initialized — daily analysis + summary at 20:00");

  // Har 30 daqiqada: SalesLead jadvalini AmoCRM bilan sinxronlash
  cron.schedule("*/30 * * * *", async () => {
    console.log("[Scheduler] SalesLead sync starting…");
    try {
      await syncAllCompaniesSalesLeads();
    } catch (err) {
      console.error("[Scheduler] SalesLead sync error:", err);
    }
  });

  // Har 2 daqiqada: ManagerVideo (VEO) operationlarini poll qilish.
  // Vertex AI generateVideos uzoq vaqt davom etadi — submit'dan keyin
  // tayyor bo'lganda DB'ga `status: ready` yozish kerak.
  cron.schedule("*/2 * * * *", async () => {
    try {
      const { pollVideoOperations } = await import("./manager-videos");
      const result = await pollVideoOperations();
      if (result.ready > 0 || result.failed > 0) {
        console.log(
          `[Scheduler] ManagerVideo poll: ready=${result.ready} failed=${result.failed} pending=${result.pending}`
        );
      }
    } catch (err) {
      console.error("[Scheduler] ManagerVideo poll error:", (err as Error).message);
    }
  });

  // Har soatda: AmoCRM sync → tahlil → note → telegram
  cron.schedule("0 * * * *", async () => {
    console.log("[Scheduler] Running hourly pipeline...");

    try {
      const credentials = await prisma.amoCredential.findMany({
        include: { company: { select: { id: true, telegramId: true, sendEachAnalysis: true } } },
      });

      if (credentials.length === 0) return;

      const twoHoursAgo = new Date();
      twoHoursAgo.setHours(twoHoursAgo.getHours() - 2);
      const dateFrom = twoHoursAgo.toISOString();

      for (const cred of credentials) {
        const companyId = cred.companyId;
        try {
          // 1. AmoCRM sync
          console.log(`[Hourly] Sync: ${companyId}`);
          const syncResult = await syncCalls(companyId, dateFrom);
          console.log(`[Hourly] Synced: ${syncResult.synced} new`);

          // 2. BATCH SCHEDULER AGENT — aqlli qaror
          // Qisqa audio (< 10) va yaqin batch (< 90 min) — kutadi.
          // Chegara yoki eskirgan audio — darhol batch.
          // Telegram'ga ROP/admin xabar beradi.
          try {
            const { batchSchedulerAgent } = await import("../agents/layer6-meta/batch-scheduler.agent");
            const result = await batchSchedulerAgent.execute(
              { companyId },
              { companyId },
            );
            if (result.success && result.data) {
              console.log(
                `[Hourly] ${companyId} batch decision: ${result.data.action} — ${result.data.reason}`,
              );
            }
          } catch (err) {
            console.error(
              `[Hourly] BatchScheduler ${companyId} xato:`,
              (err as Error).message?.substring(0, 100),
            );
          }

          // 3. Yangi tahlillar uchun AmoCRM note yuborish
          const recentAnalyzed = await prisma.audioFile.findMany({
            where: {
              companyId,
              status: "done",
              leadId: { not: null },
              createdAt: { gte: twoHoursAgo },
            },
            select: {
              id: true,
              leadId: true,
              analysis: true,
              manager: { select: { name: true } },
            },
          });

          if (recentAnalyzed.length > 0) {
            console.log(`[Hourly] Sending ${recentAnalyzed.length} notes to AmoCRM`);
            for (const audio of recentAnalyzed) {
              if (!audio.leadId || !audio.analysis) continue;
              try {
                const noteText = buildAmoNote(
                  audio.analysis as any,
                  audio.id,
                  audio.manager?.name,
                );
                await makeRequest(companyId, "post", `/leads/${audio.leadId}/notes`, [
                  { note_type: "common", params: { text: noteText } },
                ]);
                await new Promise((r) => setTimeout(r, 350));
              } catch {}
            }
          }

        } catch (err) {
          console.error(`[Hourly] Error for ${companyId}:`, err);
        }
      }

      console.log("[Scheduler] Hourly pipeline completed");
    } catch (err) {
      console.error("[Scheduler] Hourly cron error:", err);
    }
  });

  console.log("[Scheduler] Initialized — hourly pipeline (sync → analyze → notes → telegram)");

  // Har 3 soatda: AmoCRM tokenlarini proactive yangilash (expiry'ni kutmasdan).
  // AmoCRM access_token 24 soat yashaydi, refresh_token har almashinuvda yangilanib 3 oy tirik.
  // Proactive refresh → idle paytda ham token hech qachon "eskirgan" bo'lmaydi,
  // shuning uchun kelajakda refresh_token bekor bo'lib qolish ehtimoli yo'q.
  cron.schedule("0 */3 * * *", async () => {
    console.log("[Scheduler] Proactive AmoCRM token refresh...");
    try {
      const creds = await prisma.amoCredential.findMany({ select: { companyId: true } });
      for (const c of creds) {
        try {
          await refreshToken(c.companyId);
        } catch (err) {
          console.error(`[TokenRefresh] ${c.companyId} failed:`, (err as Error).message);
        }
      }
      console.log(`[Scheduler] Proactive refresh done for ${creds.length} companies`);
    } catch (err) {
      console.error("[Scheduler] Proactive refresh cron error:", err);
    }
  });

  // Boot paytida darhol bir marta refresh — PM2 restart'dan keyin ham tokenlar tez yangilanadi.
  setTimeout(async () => {
    try {
      const creds = await prisma.amoCredential.findMany({ select: { companyId: true } });
      for (const c of creds) {
        try {
          await refreshToken(c.companyId);
          console.log(`[Boot] Token refreshed: ${c.companyId}`);
        } catch (err) {
          console.error(`[Boot] Token refresh failed for ${c.companyId}:`, (err as Error).message);
        }
      }
    } catch (err) {
      console.error("[Boot] Token refresh init error:", err);
    }
  }, 5000);

  // ─── Har Yakshanba 23:00: Top performer playbook yangilash ───────────────
  // Barcha aktiv kompaniyalar uchun "Elyor formulasi"ni qayta hisoblaydi.
  // Agar isSale ma'lumotlari to'ldirilmagan bo'lsa — o'tkazib yuboradi.
  cron.schedule("0 23 * * 0", async () => {
    console.log("[Scheduler] Top performer playbook refresh starting (30-day window)...");
    try {
      await refreshAllCompanyPlaybooks();
    } catch (err) {
      console.error("[Scheduler] Top performer refresh error:", err);
    }
  });

  // ─── Har 6 soatda: Red-Alert — at-risk bitimlarni tekshirish ──────────
  cron.schedule("0 */6 * * *", async () => {
    console.log("[Scheduler] Red-Alert — at-risk deals scan...");
    try {
      const { redAlertAgent } = await import("../agents/layer5-advanced/red-alert.agent");
      const companies = await prisma.company.findMany({
        where: { isActive: true },
        select: { id: true },
      });
      for (const company of companies) {
        try {
          await redAlertAgent.execute(
            { companyId: company.id },
            { companyId: company.id },
          );
        } catch (err) {
          console.error(`[RedAlert] ${company.id}:`, err);
        }
      }
    } catch (err) {
      console.error("[Scheduler] Red-Alert error:", err);
    }
  });

  // ─── Har kuni 07:30: Knowledge-Distiller — bugungi 30 soniyalik dars ──
  cron.schedule("30 7 * * *", async () => {
    console.log("[Scheduler] Knowledge-Distiller — daily lesson...");
    try {
      const { knowledgeDistillerAgent } = await import(
        "../agents/layer5-advanced/knowledge-distiller.agent"
      );
      const companies = await prisma.company.findMany({
        where: { isActive: true },
        select: { id: true },
      });
      for (const company of companies) {
        try {
          await knowledgeDistillerAgent.execute(
            { companyId: company.id },
            { companyId: company.id },
          );
        } catch (err) {
          console.error(`[Distiller] ${company.id}:`, err);
        }
      }
    } catch (err) {
      console.error("[Scheduler] Knowledge-Distiller error:", err);
    }
  });

  // ─── Har dushanba 06:00: Playbook 7-kunlik incremental refresh ────────
  // Weekly refresh — sotuv bozori tez o'zgaradi, yangi texnikalar trendi
  // dushanba ertalab Strategist va Coach'ga yetkazilishi kerak.
  cron.schedule("0 6 * * 1", async () => {
    console.log("[Scheduler] Top performer playbook weekly refresh (7-day window)...");
    try {
      const { refreshTopPerformerPlaybook } = await import("./top-performer");
      const companies = await prisma.company.findMany({
        where: { isActive: true },
        select: { id: true, name: true },
      });
      for (const company of companies) {
        try {
          await refreshTopPerformerPlaybook(company.id, 7);
          await new Promise((r) => setTimeout(r, 2000));
        } catch (err: any) {
          console.error(`[TopPerformer/weekly] ${company.name}:`, err?.message);
        }
      }
      console.log("[Scheduler] Weekly playbook refresh done");
    } catch (err) {
      console.error("[Scheduler] Weekly playbook refresh error:", err);
    }
  });

  // ─── Har dushanba 08:00: Strategist — haftalik rejalar ────────────────
  // Har menejer uchun bu haftalik bitta diqqat joyi va mashqlar
  cron.schedule("0 8 * * 1", async () => {
    console.log("[Scheduler] Strategist — weekly plans job starting...");
    try {
      const { strategistAgent } = await import("../agents/layer3-intelligence/strategist.agent");
      const companies = await prisma.company.findMany({
        where: { isActive: true },
        select: { id: true },
      });

      for (const company of companies) {
        const managers = await prisma.manager.findMany({
          where: { companyId: company.id, isActive: true },
          select: { id: true },
        });

        for (const m of managers) {
          try {
            const result = await strategistAgent.execute(
              { managerId: m.id, companyId: company.id },
              { companyId: company.id, managerId: m.id },
            );
            if (result.success && result.data) {
              console.log(`[Strategist] ${m.id}: focus="${result.data.focusArea}"`);
            }
          } catch (err) {
            console.error(`[Strategist] ${m.id} failed:`, err);
          }
        }
      }
      console.log("[Scheduler] Strategist weekly plans done");
    } catch (err) {
      console.error("[Scheduler] Strategist error:", err);
    }
  });

  // ─── Har juma 17:00: Progress — haftalik snapshot ────────────────────
  // Strategist rejasining natijasini hisoblash, trend kuzatish
  cron.schedule("0 17 * * 5", async () => {
    console.log("[Scheduler] Progress — weekly snapshot starting...");
    try {
      const { progressAgent } = await import("../agents/layer4-delivery/progress.agent");
      const companies = await prisma.company.findMany({
        where: { isActive: true },
        select: { id: true },
      });

      for (const company of companies) {
        const managers = await prisma.manager.findMany({
          where: { companyId: company.id, isActive: true },
          select: { id: true },
        });

        for (const m of managers) {
          try {
            await progressAgent.execute(
              { managerId: m.id, companyId: company.id },
              { companyId: company.id, managerId: m.id },
            );
          } catch (err) {
            console.error(`[Progress] ${m.id} failed:`, err);
          }
        }
      }
      console.log("[Scheduler] Progress snapshot done");
    } catch (err) {
      console.error("[Scheduler] Progress error:", err);
    }
  });

  // ─── Har yakshanba 23:30: Pattern Miner — Golden Moments yig'ish ──────
  // Menejerning yutuqli daqiqalarini topadi, Coach dushanba ertalabdan
  // ularni ijobiy motivatsiya uchun ishlata boshlaydi.
  cron.schedule("30 23 * * 0", async () => {
    console.log("[Scheduler] Pattern Miner — golden moments job starting...");
    try {
      const { patternMinerAgent } = await import("../agents/layer2-quality/pattern-miner.agent");
      const companies = await prisma.company.findMany({
        where: { isActive: true },
        select: { id: true },
      });

      for (const company of companies) {
        const managers = await prisma.manager.findMany({
          where: { companyId: company.id, isActive: true },
          select: { id: true },
        });

        for (const m of managers) {
          try {
            const result = await patternMinerAgent.execute(
              { managerId: m.id, companyId: company.id },
              { companyId: company.id, managerId: m.id },
            );
            if (result.success && result.data) {
              console.log(
                `[PatternMiner] ${m.id}: ${result.data.moments.length} new, ${result.data.alreadyExisting} existing`,
              );
            }
          } catch (err) {
            console.error(`[PatternMiner] ${m.id} failed:`, err);
          }
        }
      }
      console.log("[Scheduler] Pattern Miner job done");
    } catch (err) {
      console.error("[Scheduler] Pattern Miner error:", err);
    }
  });

  // ─── Har oyning 1-kunida 02:00: Objection library yangilash (B2-4) ───
  // Oylik refresh — Gemini Pro qimmat, shuning uchun seyrek
  cron.schedule("0 2 1 * *", async () => {
    console.log("[Scheduler] Objection library monthly refresh starting...");
    try {
      await refreshAllObjectionLibraries();
    } catch (err) {
      console.error("[Scheduler] Objection library refresh error:", err);
    }
  });

  // ─── Har Dushanba 09:00: Haftalik funnel alert (ROP/Admin) ───────────────
  cron.schedule("0 9 * * 1", async () => {
    console.log("[Scheduler] Weekly funnel alert starting...");
    try {
      const companies = await prisma.company.findMany({
        where: { isActive: true, telegramEnabled: true, telegramId: { not: null } },
        select: { id: true, name: true, telegramId: true, topPerformerPlaybook: true },
      });

      const since7 = new Date();
      since7.setDate(since7.getDate() - 7);

      for (const company of companies) {
        try {
          const files = await prisma.audioFile.findMany({
            where: { companyId: company.id, status: "done", createdAt: { gte: since7 } },
            select: {
              isSale: true,
              managerId: true,
              manager: { select: { name: true } },
              analysis: { select: { managerSpeech: true, errors: true, objections: true } },
            },
          });

          if (files.length < 5) continue;

          const total = files.length;
          const totalSales = files.filter((f) => f.isSale).length;
          const conversionRate = Math.round((totalSales / total) * 100 * 10) / 10;

          // Speech violations
          const speechViolations = files.filter((f) => (f.analysis?.managerSpeech ?? 0) > 70);
          const speechViolationPercent = Math.round((speechViolations.length / total) * 100);
          const mgrSpeechAcc: Record<string, { sum: number; count: number; name: string }> = {};
          for (const f of speechViolations) {
            if (!f.managerId || !f.manager) continue;
            const mid = f.managerId;
            if (!mgrSpeechAcc[mid]) mgrSpeechAcc[mid] = { sum: 0, count: 0, name: f.manager.name };
            mgrSpeechAcc[mid].sum += f.analysis?.managerSpeech ?? 0;
            mgrSpeechAcc[mid].count += 1;
          }
          const speechWorstManagers = Object.values(mgrSpeechAcc)
            .map((s) => ({ managerName: s.name, ratio: Math.round(s.sum / s.count) }))
            .sort((a, b) => b.ratio - a.ratio)
            .slice(0, 2);

          // Surrender
          const surrenderedFiles = files.filter((f) =>
            ((f.analysis?.errors as any[]) || []).some((e: any) => e.type === "E'tirozga javob berilmadi")
          );
          const withObjFiles = files.filter((f) => ((f.analysis?.objections as any[]) || []).length > 0);
          const surrenderPercent = withObjFiles.length > 0
            ? Math.round((surrenderedFiles.length / withObjFiles.length) * 100)
            : 0;
          const objTypeCount: Record<string, number> = {};
          for (const f of surrenderedFiles) {
            for (const o of ((f.analysis?.objections as any[]) || [])) {
              objTypeCount[o.type] = (objTypeCount[o.type] || 0) + 1;
            }
          }
          const topObjEntry = Object.entries(objTypeCount).sort((a, b) => b[1] - a[1])[0];

          // Open endings
          const openEndingFiles = files.filter((f) =>
            ((f.analysis?.errors as any[]) || []).some((e: any) => e.type === "Yakunlash zaif")
          );
          const openEndingPercent = Math.round((openEndingFiles.length / total) * 100);
          const mgrOpenAcc: Record<string, { count: number; name: string }> = {};
          for (const f of openEndingFiles) {
            if (!f.managerId || !f.manager) continue;
            const mid = f.managerId;
            if (!mgrOpenAcc[mid]) mgrOpenAcc[mid] = { count: 0, name: f.manager.name };
            mgrOpenAcc[mid].count += 1;
          }
          const openEndingWorstManagers = Object.values(mgrOpenAcc)
            .sort((a, b) => b.count - a.count)
            .slice(0, 2)
            .map((m) => ({ managerName: m.name, count: m.count }));

          // Top performer
          const playbook = company.topPerformerPlaybook as Record<string, any> | null;
          const topTechnique = (playbook?.techniques || [])[0]
            ? `${playbook!.techniques[0].name}: "${playbook!.techniques[0].example}"`
            : undefined;

          await sendWeeklyFunnelAlert(company.telegramId!, {
            companyName: company.name,
            totalCalls: total,
            totalSales,
            conversionRate,
            speechViolationPercent,
            speechWorstManagers,
            surrenderPercent,
            surrenderWorstType: topObjEntry?.[0] || "Narx",
            surrenderWorstCount: topObjEntry?.[1] || 0,
            openEndingPercent,
            openEndingWorstManagers,
            topPerformerName: playbook?.managerName,
            topPerformerConversion: playbook?.conversionRate,
            topPerformerTechnique: topTechnique,
            estimatedLostDeals: Math.round(surrenderedFiles.length * (conversionRate / 100)) +
              Math.round(openEndingFiles.length * 0.15),
          });
        } catch (compErr) {
          console.error(`[Scheduler] Weekly funnel alert error for ${company.name}:`, compErr);
        }
      }
    } catch (err) {
      console.error("[Scheduler] Weekly funnel alert global error:", err);
    }
  });

  // ─── Har kuni 09:30: Follow-up overdue alerts (B2-2) ───────────────────
  // "O'ylayman" dedi, lekin menejer qaytib qo'ng'iroq qilmadi — alert
  cron.schedule("30 9 * * *", async () => {
    console.log("[Scheduler] Daily follow-up alerts starting...");
    try {
      const companies = await prisma.company.findMany({
        where: { isActive: true, telegramEnabled: true },
        select: {
          id: true,
          name: true,
          topPerformerPlaybook: true,
        },
      });

      for (const company of companies) {
        try {
          const overdue = await getOverdueFollowups(company.id);
          if (overdue.length === 0) continue;

          // Menejer bo'yicha guruhlash
          const byManager: Record<string, typeof overdue> = {};
          for (const item of overdue) {
            if (!item.managerId || !item.managerTelegramId) continue;
            if (!byManager[item.managerId]) byManager[item.managerId] = [];
            byManager[item.managerId].push(item);
          }

          const playbook = company.topPerformerPlaybook as Record<string, any> | null;
          const topResponse = playbook?.objectionHandling?.[0]?.response as string | undefined;

          for (const [, items] of Object.entries(byManager)) {
            const first = items[0];
            if (!first.managerTelegramId || !first.managerName) continue;
            try {
              await sendManagerFollowupAlert(
                first.managerTelegramId,
                first.managerName,
                items.map((i) => ({
                  clientPhone: i.clientPhone,
                  daysOverdue: i.daysOverdue,
                  reasonLabel: followupReasonLabel(i.followupReason),
                  phrase: i.followupPhrase,
                })),
                topResponse
              );
            } catch (sendErr) {
              console.error(`[Scheduler] Followup alert send error:`, sendErr);
            }
          }
        } catch (compErr) {
          console.error(`[Scheduler] Followup alert error for ${company.name}:`, compErr);
        }
      }
    } catch (err) {
      console.error("[Scheduler] Daily followup global error:", err);
    }
  });

  // Guardian Agent CRON O'CHIRILGAN — avtomatik Flash batch ishga tushishi
  // Vertex quotasini iste'mol qilardi. Endi xatolar qo'lda Audio Detail sahifasida
  // "Qayta tahlil qilish" tugmasi orqali tuzatiladi.

  // ─── EDIT-006/007/008/009: Telegram avtomat hisobotlar (20:10 Toshkent) ───
  // Mijoz qo'lda har kuni screenshot tashlashdan qutuladi.
  // 20:10 da 4 ta xabar ketma-ket yuboriladi (umumiy → per sotuvchi → audit → 9-kunlik xulosa).
  // DISABLE_DAILY_REPORTS=1 env orqali o'chiriladi (test rejimida).
  if (process.env.DISABLE_DAILY_REPORTS !== "1") {
    // EDIT-006: Umumiy ko'rsatkichlar — 20:10
    cron.schedule(
      "10 20 * * *",
      async () => {
        console.log("[Scheduler] EDIT-006 Umumiy hisobot (20:10 Toshkent)...");
        try {
          await sendUmumiyReport();
        } catch (err) {
          console.error("[Scheduler] EDIT-006 error:", err);
        }
      },
      { timezone: "Asia/Tashkent" },
    );

    // EDIT-007: Per sotuvchi hisobot — 20:11 (1 daqiqa keyin, rate-limit uchun)
    cron.schedule(
      "11 20 * * *",
      async () => {
        console.log("[Scheduler] EDIT-007 Per sotuvchi hisobot (20:11 Toshkent)...");
        try {
          await sendPerSalesmanReport();
        } catch (err) {
          console.error("[Scheduler] EDIT-007 error:", err);
        }
      },
      { timezone: "Asia/Tashkent" },
    );

    // EDIT-008: Audit avtomat hisobot — 20:12 (avval o'chirilgan, qayta yoqildi)
    cron.schedule(
      "12 20 * * *",
      async () => {
        console.log("[Scheduler] EDIT-008 Audit hisobot (20:12 Toshkent)...");
        try {
          await sendAuditReport();
        } catch (err) {
          console.error("[Scheduler] EDIT-008 error:", err);
        }
      },
      { timezone: "Asia/Tashkent" },
    );

    // EDIT-009: 9 kunlik AI xulosa — 20:13 (Claude/Gemini API call)
    cron.schedule(
      "13 20 * * *",
      async () => {
        console.log("[Scheduler] EDIT-009 9-kunlik AI xulosa (20:13 Toshkent)...");
        try {
          await send9DaySummary();
        } catch (err) {
          console.error("[Scheduler] EDIT-009 error:", err);
        }
      },
      { timezone: "Asia/Tashkent" },
    );

    console.log(
      "[Scheduler] EDIT-006/007/008/009 cron'lar yoqildi (20:10/11/12/13 Asia/Tashkent)",
    );
  } else {
    console.log("[Scheduler] DISABLE_DAILY_REPORTS=1 — EDIT-006-009 o'chirilgan");
  }

  // ─── EDIT-014: Jarima (kech qolish/kelmaslik) hisoblash — 20:30 Toshkent ───
  // Kunning oxirida (boshqa kunlik hisobotlardan keyin) jarimani hisoblaymiz:
  // - Kelmaganga absenceFee.
  // - Kech kelganga delay * ratePerMin.
  // - Vaqtida kelgan (yoki grace ichida) — 0 so'm.
  // DISABLE_JARIMA_CRON=1 env orqali o'chiriladi (test rejimida).
  if (process.env.DISABLE_JARIMA_CRON !== "1") {
    cron.schedule(
      "30 20 * * *",
      async () => {
        console.log("[Scheduler] EDIT-014 Jarima hisoblash (20:30 Toshkent)...");
        try {
          const result = await calculateDailyPenalties(new Date());
          console.log(
            `[Scheduler] EDIT-014 done — ${result.processed} records, ${result.companies} companies`,
          );
        } catch (err) {
          console.error("[Scheduler] EDIT-014 error:", err);
        }
      },
      { timezone: "Asia/Tashkent" },
    );
    console.log("[Scheduler] EDIT-014 jarima cron yoqildi (20:30 Asia/Tashkent)");
  } else {
    console.log("[Scheduler] DISABLE_JARIMA_CRON=1 — EDIT-014 o'chirilgan");
  }

  // ─── EDIT-033 + EDIT-034: Haftalik Smart Playlists + Voice Awards ────
  // Yakshanba 22:00 Toshkent vaqtida — hafta yakuni:
  //   1. Har aktiv kompaniya uchun 8 kategoriya bo'yicha playlist yaratiladi.
  //   2. 5 ta kategoriya bo'yicha Voice Awards aniqlanadi.
  //   3. Awards Telegram orqali e'lon qilinadi.
  // DISABLE_WEEKLY_PLAYLISTS=1 env orqali o'chiriladi (test rejimida).
  if (process.env.DISABLE_WEEKLY_PLAYLISTS !== "1") {
    cron.schedule(
      "0 22 * * 0",
      async () => {
        console.log("[Scheduler] EDIT-033+034 Haftalik Smart Playlists + Voice Awards (22:00 Toshkent)...");
        try {
          const weekStart = getWeekStart(new Date());
          const companies = await prisma.company.findMany({
            where: { isActive: true },
            select: { id: true, name: true },
          });
          for (const company of companies) {
            try {
              const playlists = await generateWeeklyPlaylists(company.id, weekStart);
              const awards = await generateWeeklyAwards(company.id, weekStart);
              console.log(
                `[WeeklyPlaylists] ${company.name}: ${playlists.length} playlist, ${awards.length} award`,
              );
              // Awards Telegram e'loni — yakka try blokda, xato bo'lsa ham keyingi kompaniyaga o'tamiz
              try {
                await sendWeeklyAwards(company.id, weekStart);
              } catch (telegramErr) {
                console.error(
                  `[WeeklyPlaylists] ${company.name} telegram xato:`,
                  (telegramErr as Error).message,
                );
              }
            } catch (companyErr) {
              console.error(
                `[WeeklyPlaylists] ${company.name} xato:`,
                (companyErr as Error).message,
              );
            }
          }
          console.log("[Scheduler] EDIT-033+034 done");
        } catch (err) {
          console.error("[Scheduler] EDIT-033+034 global error:", err);
        }
      },
      { timezone: "Asia/Tashkent" },
    );
    console.log("[Scheduler] EDIT-033+034 haftalik cron yoqildi (yakshanba 22:00 Asia/Tashkent)");
  } else {
    console.log("[Scheduler] DISABLE_WEEKLY_PLAYLISTS=1 — EDIT-033+034 o'chirilgan");
  }
};

// AI note generatsiya (Gemini Flash)
/**
 * AmoCRM lead note'ini analysis datasidan boy formatda yig'adi.
 * Qo'shimcha Flash call'siz — barcha ma'lumotlar analysis ichida allaqachon bor.
 */
export function buildAmoNote(analysis: any, audioId: string, managerName?: string | null): string {
  const lines: string[] = [];

  const score = analysis.overallScore ?? 0;
  const leadQ = analysis.leadQuality || "—";
  const heat = analysis.leadHeatScore;
  lines.push(`📊 SalesAI tahlili`);
  lines.push(
    `Ball: ${score}/100 · Lead: ${leadQ}${typeof heat === "number" ? ` (heat ${heat})` : ""}${
      managerName ? ` · Menejer: ${managerName}` : ""
    }`,
  );
  lines.push("");

  // 👤 Mijoz haqida — qualification + voiceOfCustomer
  const q = analysis.qualification || {};
  const voc = analysis.voiceOfCustomer || {};
  const clientBlock: string[] = [];

  const pain =
    voc.mainPain ||
    q.identifiedPain?.value ||
    q.identifiedPain?.note;
  if (pain) clientBlock.push(`• Asosiy muammo: ${pain}`);

  const expectations: string[] = Array.isArray(voc.expectations) ? voc.expectations : [];
  if (expectations.length > 0) {
    clientBlock.push(`• Kutayotgani: ${expectations.slice(0, 3).join(", ")}`);
  }

  const buying: string[] = Array.isArray(voc.buyingCriteria) ? voc.buyingCriteria : [];
  if (buying.length > 0) {
    clientBlock.push(`• Tanlash mezoni: ${buying.slice(0, 3).join(", ")}`);
  }

  const metric = q.metric?.value;
  if (metric) clientBlock.push(`• Maqsad/metrika: ${metric}`);

  const eb = q.economicBuyer;
  if (eb?.note) {
    clientBlock.push(`• Qaror qabul qiluvchi: ${eb.note}`);
  } else if (eb?.identified === true) {
    clientBlock.push(`• Qaror qabul qiluvchi: aniqlandi`);
  }

  const budget = q.budgetSignal;
  if (budget) {
    const label =
      budget === "strong" ? "kuchli" :
      budget === "weak" ? "zaif" :
      budget === "vague" ? "noaniq" : budget;
    clientBlock.push(`• Byudjet signali: ${label}`);
  }

  const urgency: string[] = Array.isArray(voc.urgencySignals) ? voc.urgencySignals : [];
  if (urgency.length > 0) {
    clientBlock.push(`• Shoshilinch: ${urgency.slice(0, 2).join(", ")}`);
  }

  if (clientBlock.length > 0) {
    lines.push(`👤 Mijoz haqida:`);
    lines.push(...clientBlock);
    lines.push("");
  }

  // 💬 E'tirozlar
  const objections: any[] = Array.isArray(analysis.objections) ? analysis.objections : [];
  if (objections.length > 0) {
    lines.push(`💬 E'tirozlar:`);
    objections.slice(0, 5).forEach((o, i) => {
      const type = o.type || o.objection || o.name || "—";
      const count = o.count ? ` (${o.count}x)` : "";
      lines.push(`${i + 1}. ${type}${count}`);
    });
    lines.push("");
  }

  // 🎯 Intent signallari
  const intent = analysis.intentSignals || {};
  const strong: any[] = Array.isArray(intent.strong) ? intent.strong : [];
  const weak: any[] = Array.isArray(intent.weak) ? intent.weak : [];
  if (strong.length > 0 || weak.length > 0) {
    const trend = intent.trend ? ` (trend: ${intent.trend})` : "";
    lines.push(`🎯 Qiziqish signallari${trend}:`);
    strong.slice(0, 2).forEach((s) => {
      const phrase = s.phrase || s.quote || "";
      const why = s.interpretation || s.why || "";
      lines.push(`🟢 "${phrase}"${why ? ` — ${why}` : ""}`);
    });
    weak.slice(0, 2).forEach((w) => {
      const phrase = w.phrase || w.quote || "";
      const why = w.interpretation || w.why || "";
      lines.push(`🟡 "${phrase}"${why ? ` — ${why}` : ""}`);
    });
    lines.push("");
  }

  // 🤝 Va'dalar
  const promises: any[] = Array.isArray(analysis.promises) ? analysis.promises : [];
  if (promises.length > 0) {
    lines.push(`🤝 Va'dalar:`);
    promises.slice(0, 5).forEach((p, i) => {
      const what = p.what || p.promise || "—";
      const deadline = p.deadline || (p.deadlineDays ? `${p.deadlineDays} kun` : "");
      lines.push(`${i + 1}. ${what}${deadline ? ` — ${deadline}` : ""}`);
    });
    lines.push("");
  }

  // 🔔 Follow-up
  if (analysis.requiresFollowup) {
    const reason = analysis.followupReason || "";
    const reasonLabel =
      reason === "thinking" ? "o'ylayman" :
      reason === "family_consultation" ? "oila bilan maslahat" :
      reason === "boss_consultation" ? "rahbar bilan maslahat" :
      reason === "price" ? "narx" :
      reason === "timing" ? "vaqt" :
      reason || "—";
    lines.push(`🔔 FOLLOW-UP KERAK`);
    lines.push(`Sabab: ${reasonLabel}`);
    if (analysis.followupDeadline) {
      const d = new Date(analysis.followupDeadline);
      lines.push(`Qachongacha: ${d.toISOString().substring(0, 10)}`);
    }
    if (analysis.followupPhrase) {
      lines.push(`Mijoz iborasi: "${analysis.followupPhrase}"`);
    }
    lines.push("");
  }

  // ❌ Asosiy xatolar
  const errors: any[] = Array.isArray(analysis.errors) ? analysis.errors : [];
  if (errors.length > 0) {
    lines.push(`❌ Menejer xatolari:`);
    errors.slice(0, 3).forEach((e, i) => {
      const type = e.type || e.error || e.name || "—";
      lines.push(`${i + 1}. ${type}`);
    });
    lines.push("");
  }

  // 📝 Xulosa
  if (analysis.summary) {
    lines.push(`📝 Xulosa:`);
    lines.push(analysis.summary);
    lines.push("");
  }

  lines.push(`🔗 Batafsil: https://visionsalesai.asosit.uz/audio/${audioId}`);

  return lines.join("\n");
}

// To'xtatish uchun flag
const backfillRunning = new Map<string, boolean>();

export const stopBackfill = (companyId: string) => {
  backfillRunning.set(companyId, false);
};

/**
 * Faqat aktiv menejerlar + CRM dan sinhronlangan pending audio fayllarni tahlil qilish.
 * Vision: online Gemini taqiqlangan — Vertex AI batch'ga yo'naltiriladi.
 */
export const runBackfill = async (companyId: string): Promise<number> => {
  console.log(`[Backfill] ${companyId} → Vertex AI batch`);
  backfillRunning.set(companyId, true);
  try {
    return await runBatchBackfill(companyId);
  } finally {
    backfillRunning.set(companyId, false);
  }
};
