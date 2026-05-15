import express from "express";
import cors from "cors";
import authRoutes from "./routes/auth";
import ssoRouter from "./routes/sso";
import managersRoutes from "./routes/managers";
import criteriaRoutes from "./routes/criteria";
import profileRoutes from "./routes/profile";
import audioRoutes from "./routes/audio";
import amocrmRoutes from "./routes/amocrm";
import amoWebhookRoutes from "./routes/amo-webhook";
import dashboardRoutes from "./routes/dashboard";
import ratingRoutes from "./routes/rating";
import summariesRoutes from "./routes/summaries";
import voronkaRoutes from "./routes/voronka";
import plansRoutes from "./routes/plans";
import coachRoutes from "./routes/coach";
import pipelineMappingRoutes from "./routes/pipeline-mapping";
import voiceExamRoutes from "./routes/voice-exam";
import voiceTestRoutes from "./routes/voice-test";
import examStatsRoutes from "./routes/exam-stats";
import featurePermissionsRoutes from "./routes/feature-permissions";
// import adminRoutes from "./routes/admin"; // Super admin — keyinroq
import funnelRoutes from "./routes/funnel";
import leadsRoutes from "./routes/leads";
import knowledgeRoutes from "./routes/knowledge";
import playlistsRoutes from "./routes/playlists";
import awardsRoutes from "./routes/awards";
import searchRoutes from "./routes/search";
import salesRoutes from "./routes/sales";
import auditRoutes from "./routes/audit";
import auditTemplateRoutes from "./routes/audit-template";
import clientsRoutes from "./routes/clients";
import scenariosRoutes from "./routes/scenarios";
import agentsRoutes from "./routes/agents";
import departmentsRoutes from "./routes/departments";
import managerVideosRoutes from "./routes/manager-videos";
import lessonsRoutes from "./routes/lessons";
import myLessonsRoutes from "./routes/my-lessons";
import custdevRoutes from "./routes/custdev";
import permissionsRoutes from "./routes/permissions";
import certificatesRoutes from "./routes/certificates";
import costsRoutes from "./routes/costs";
import publicRoutes from "./routes/public";
import workControlRoutes from "./routes/work-control";
import jarimaRoutes from "./routes/jarima";
import filterPresetRoutes from "./routes/filter-preset";
import kpiRoutes from "./routes/kpi";
import trainingRoutes from "./routes/training";
import followupRoutes from "./routes/followup";
import tariffRoutes from "./routes/tariffs";
import geoRoutes from "./routes/geo";
import managerAmocrmStatusRoutes from "./routes/manager-amocrm-status";
import { errorHandler } from "./middlewares/errorHandler";

const app = express();

app.use(cors({
  origin: (origin, callback) => {
    const allowed = [
      process.env.FRONTEND_URL || "http://localhost:5173",
      "http://localhost:5173",
      "https://salesaiasosit.vercel.app",
    ];
    if (!origin || allowed.includes(origin)) {
      callback(null, true);
    } else {
      callback(null, true); // Barcha originlarga ruxsat
    }
  },
  credentials: true,
}));

app.use(express.json({ limit: "100mb" }));
app.use(express.urlencoded({ extended: true, limit: "100mb" }));

// Test celebration WS event (public, dev/test) — broadcast'ni tekshirish uchun
import { testCelebration as _testCelebration } from "./controllers/admin.controller";
app.post("/api/test-celebration/:managerId", (req, res) => { _testCelebration(req, res).catch((e) => res.status(500).json({ ok: false, error: (e as Error).message })); });

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/auth", ssoRouter);
app.use("/api/managers", managersRoutes);
app.use("/api/criteria", criteriaRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/audio", audioRoutes);
app.use("/api/amocrm", amocrmRoutes);
app.use("/api/amo-webhook", amoWebhookRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/rating", ratingRoutes);
app.use("/api/summaries", summariesRoutes);
app.use("/api/voronka", voronkaRoutes);
app.use("/api/plans", plansRoutes);
app.use("/api/coach", coachRoutes);
app.use("/api/pipeline-mapping", pipelineMappingRoutes);
app.use("/api/voice-exam", voiceExamRoutes);
app.use("/api/voice-test", voiceTestRoutes);
app.use("/api/funnel", funnelRoutes);
app.use("/api/leads", leadsRoutes);
app.use("/api/knowledge", knowledgeRoutes);
app.use("/api/playlists", playlistsRoutes);
app.use("/api/awards", awardsRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/sales", salesRoutes);
app.use("/api/audit", auditRoutes);
app.use("/api/audit-templates", auditTemplateRoutes);
app.use("/api/clients", clientsRoutes);
app.use("/api/scenarios", scenariosRoutes);
app.use("/api/exam-stats", examStatsRoutes);
app.use("/api/feature-permissions", featurePermissionsRoutes);
app.use("/api/agents", agentsRoutes);
app.use("/api/departments", departmentsRoutes);
// IMPORTANT: /api/public BEFORE manager-videos (which mounts at /api and applies authMiddleware)
app.use("/api/public", publicRoutes);
app.use("/api", managerVideosRoutes); // managers/:id/photo, manager-videos/:id/...
app.use("/api/lessons", lessonsRoutes);
app.use("/api/my/lessons", myLessonsRoutes);
app.use("/api/custdev", custdevRoutes);
app.use("/api/permissions", permissionsRoutes);
app.use("/api/certificates", certificatesRoutes);
app.use("/api/costs", costsRoutes);
app.use("/api/work-control", workControlRoutes);
app.use("/api/jarima", jarimaRoutes);
app.use("/api/filter-presets", filterPresetRoutes);
app.use("/api/kpi", kpiRoutes);
app.use("/api/training", trainingRoutes);
// EDIT-028 — Follow-up tasks (ishlanayotgan lidlar uchun qayta qo'ng'iroq reja)
app.use("/api/followup-tasks", followupRoutes);
// EDIT-038 — Konsultant tarif tizimi (online kurs tariflari)
app.use("/api/tariffs", tariffRoutes);
// EDIT-039 — Mijoz viloyatiga qarab onlayn/ofis taklif
app.use("/api/geo", geoRoutes);
// EDIT-041 — Manager AmoCRM bog'lanish statusi (existing managersRoutes ustiga qo'shimcha)
app.use("/api/managers", managerAmocrmStatusRoutes);
// app.use("/api/admin", adminRoutes); // Super admin — keyinroq

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Error handler
app.use(errorHandler);

export default app;
