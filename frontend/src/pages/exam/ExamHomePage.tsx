import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Mic, Clock, Trophy, TrendingUp, AlertTriangle, X, Users, UserPlus, Trash2, Play, ListChecks, Filter, Sparkles, RefreshCw, CheckCircle2 } from "lucide-react";
import { voiceExamService, examAdminService, companyTestService } from "../../services/voice-exam.service";
import { useAuth } from "../../store/authStore";
import Badge from "../../components/ui/Badge";
import Skeleton from "../../components/ui/Skeleton";

const difficultyColors: Record<string, string> = {
  easy: "#10b981",
  medium: "#f59e0b",
  hard: "#ef4444",
};

const difficultyLabels: Record<string, string> = {
  easy: "Oson",
  medium: "O'rta",
  hard: "Qiyin",
};

/* ───── ADMIN: KOMPANIYA TESTI (savollar banki) ───── */
const CompanyTestAdminView: React.FC = () => {
  const [pool, setPool] = useState<{
    count: number;
    updatedAt: string | null;
    questions: Array<{ q: string; options: string[]; correctIdx: number; explanation: string; topic?: string }>;
  } | null>(null);
  const [history, setHistory] = useState<Array<{
    id: string;
    score: number | null;
    passed: boolean;
    startedAt: string;
    completedAt: string | null;
    manager: { id: string; name: string; role: string };
  }>>([]);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [showQuestions, setShowQuestions] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [p, h] = await Promise.all([
        companyTestService.adminPool().catch(() => ({ count: 0, updatedAt: null, questions: [] })),
        companyTestService.history().catch(() => []),
      ]);
      setPool(p);
      setHistory(h);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const regenerate = async () => {
    if (!window.confirm("Savollar bankini Gemini orqali qaytadan generatsiya qilamizmi? Eski savollar o'chiriladi.")) return;
    setRegenerating(true);
    try {
      await companyTestService.adminRegenerate();
      await load();
    } catch (e: any) {
      alert(e?.response?.data?.error || "Generatsiyada xatolik");
    } finally {
      setRegenerating(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-32 w-full" rounded="xl" />
        <Skeleton className="h-24 w-full" rounded="xl" />
      </div>
    );
  }

  const completed = history.filter((h) => h.completedAt);
  const avgScore = completed.length > 0
    ? Math.round(completed.reduce((a, b) => a + (b.score || 0), 0) / completed.length)
    : 0;
  const passedCount = completed.filter((h) => h.passed).length;

  return (
    <div className="space-y-5">
      {/* Pool status */}
      <div
        className="rounded-2xl p-5 border-2"
        style={{
          borderColor: "#8b5cf6",
          background: "linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%)",
        }}
      >
        <div className="flex items-start gap-4">
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ backgroundColor: "#8b5cf6", color: "#fff" }}
          >
            <Sparkles size={24} />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-bold text-base md:text-lg" style={{ color: "#5b21b6" }}>
              Savollar banki — Gemini AI
            </h3>
            <p className="text-xs md:text-sm" style={{ color: "#6d28d9" }}>
              Kompaniya ma'lumotlari (kurs, playbook, senariylar)dan AI 50 ta savol generatsiya qiladi
            </p>
            <div className="mt-3 flex items-center gap-4 flex-wrap">
              <div>
                <div className="text-2xl font-black" style={{ color: "#5b21b6" }}>{pool?.count ?? 0}</div>
                <div className="text-[10px] uppercase tracking-wider" style={{ color: "#8b5cf6" }}>jami savol</div>
              </div>
              <div>
                <div className="text-sm font-semibold" style={{ color: "#5b21b6" }}>
                  {pool?.updatedAt ? new Date(pool.updatedAt).toLocaleDateString("uz") : "—"}
                </div>
                <div className="text-[10px] uppercase tracking-wider" style={{ color: "#8b5cf6" }}>oxirgi yangilash</div>
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 mt-4">
          <button
            onClick={regenerate}
            disabled={regenerating}
            className="px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
            style={{ background: "linear-gradient(135deg, #8b5cf6, #6d28d9)", color: "#fff" }}
          >
            <RefreshCw size={14} className={regenerating ? "animate-spin" : ""} />
            {regenerating ? "Generatsiya qilinmoqda... (~1 daq)" : "Savollarni qayta yaratish"}
          </button>
          {pool && pool.count > 0 && (
            <button
              onClick={() => setShowQuestions((v) => !v)}
              className="px-4 py-2 rounded-lg text-xs font-semibold border"
              style={{ borderColor: "#8b5cf6", color: "#8b5cf6" }}
            >
              {showQuestions ? "Yashirish" : `Savollarni ko'rish (${pool.count})`}
            </button>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="p-3 rounded-xl border border-border" style={{ backgroundColor: "var(--color-card-bg)" }}>
          <div className="text-xs text-secondary mb-1">Topshirildi</div>
          <div className="text-xl font-bold">{completed.length}</div>
        </div>
        <div className="p-3 rounded-xl border border-border" style={{ backgroundColor: "var(--color-card-bg)" }}>
          <div className="text-xs text-secondary mb-1">O'rtacha ball</div>
          <div className="text-xl font-bold" style={{
            color: avgScore >= 85 ? "#10b981" : avgScore >= 60 ? "#f59e0b" : avgScore > 0 ? "#ef4444" : undefined,
          }}>
            {completed.length > 0 ? `${avgScore}%` : "—"}
          </div>
        </div>
        <div className="p-3 rounded-xl border border-border" style={{ backgroundColor: "var(--color-card-bg)" }}>
          <div className="text-xs text-secondary mb-1">O'tdi</div>
          <div className="text-xl font-bold text-green-500">{passedCount}/{completed.length || 0}</div>
        </div>
      </div>

      {/* Questions list */}
      {showQuestions && pool && pool.questions.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-semibold text-sm">Savollar ({pool.questions.length})</h3>
          {pool.questions.map((q, i) => (
            <div
              key={i}
              className="rounded-xl border p-3"
              style={{ backgroundColor: "var(--color-card-bg)", borderColor: "var(--color-border)" }}
            >
              <div className="flex items-start gap-2 mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded flex-shrink-0 mt-0.5"
                  style={{ backgroundColor: "#8b5cf615", color: "#8b5cf6" }}>
                  {i + 1}
                </span>
                {q.topic && (
                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded flex-shrink-0 mt-0.5"
                    style={{ backgroundColor: "var(--color-primary-bg)", color: "var(--text-secondary)" }}>
                    {q.topic}
                  </span>
                )}
              </div>
              <p className="text-sm font-medium mb-2">{q.q}</p>
              <div className="space-y-1 mb-2">
                {q.options.map((opt, j) => (
                  <div
                    key={j}
                    className="flex items-center gap-2 px-2 py-1.5 rounded text-xs border"
                    style={{
                      borderColor: j === q.correctIdx ? "#10b981" : "var(--color-border)",
                      backgroundColor: j === q.correctIdx ? "#10b98110" : "transparent",
                    }}
                  >
                    <span className="font-semibold text-secondary">{String.fromCharCode(65 + j)}.</span>
                    <span className="flex-1">{opt}</span>
                    {j === q.correctIdx && <CheckCircle2 size={14} className="text-green-600" />}
                  </div>
                ))}
              </div>
              <p className="text-xs text-secondary italic">💡 {q.explanation}</p>
            </div>
          ))}
        </div>
      )}

      {/* Recent attempts */}
      {history.length > 0 && (
        <div>
          <h3 className="font-semibold text-sm mb-2">Oxirgi urinishlar</h3>
          <div className="space-y-1.5">
            {history.slice(0, 10).map((h) => (
              <div
                key={h.id}
                className="rounded-lg border p-3 flex items-center gap-3"
                style={{ backgroundColor: "var(--color-card-bg)", borderColor: "var(--color-border)" }}
              >
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-sm font-bold"
                  style={{
                    backgroundColor: h.passed ? "#10b98115" : h.completedAt ? "#ef444415" : "var(--color-primary-bg)",
                    color: h.passed ? "#10b981" : h.completedAt ? "#ef4444" : "var(--text-secondary)",
                  }}
                >
                  {h.score != null ? `${h.score}` : "—"}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm truncate">{h.manager.name}</div>
                  <div className="text-[11px] text-secondary">
                    {new Date(h.startedAt).toLocaleString("uz")} ·{" "}
                    {h.completedAt ? (h.passed ? "✓ O'tdi" : "✗ O'ta olmadi") : "Davom etmoqda"}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/* ───── SHARED: ALL RESULTS (boss + ROP) ───── */
const AllResultsView: React.FC = () => {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterSalesperson, setFilterSalesperson] = useState<string>("");
  const [filterStatus, setFilterStatus] = useState<"all" | "completed" | "abandoned">("all");

  useEffect(() => {
    voiceExamService
      .history()
      .then((d) => setSessions(Array.isArray(d) ? d : []))
      .catch(() => setSessions([]))
      .finally(() => setLoading(false));
  }, []);

  const salespeople = useMemo(() => {
    const map = new Map<string, { id: string; name: string; role?: string }>();
    sessions.forEach((s) => {
      const sp = s.salesperson;
      if (sp?.id && !map.has(sp.id)) map.set(sp.id, sp);
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [sessions]);

  const filtered = sessions.filter((s) => {
    if (filterSalesperson && s.salesperson?.id !== filterSalesperson) return false;
    if (filterStatus !== "all" && s.status !== filterStatus) return false;
    return true;
  });

  const completed = filtered.filter((s) => s.status === "completed");
  const avgScore = completed.length > 0
    ? Math.round(completed.reduce((a, b) => a + (b.overallScore || 0), 0) / completed.length)
    : 0;
  const totalMinutes = Math.round(filtered.reduce((a, b) => a + (b.duration || 0), 0) / 60);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="p-3 rounded-xl border border-border space-y-2"
              style={{ backgroundColor: "var(--color-card-bg)" }}
            >
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-6 w-12" />
            </div>
          ))}
        </div>
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-14 w-full" rounded="xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Quick stats */}
      <div className="grid grid-cols-3 gap-3 mb-4">
        <div className="p-3 rounded-xl border border-border" style={{ backgroundColor: "var(--color-card-bg)" }}>
          <div className="text-xs text-secondary mb-1">Jami imtihon</div>
          <div className="text-xl font-bold">{filtered.length}</div>
        </div>
        <div className="p-3 rounded-xl border border-border" style={{ backgroundColor: "var(--color-card-bg)" }}>
          <div className="text-xs text-secondary mb-1">O'rtacha ball</div>
          <div className="text-xl font-bold" style={{
            color: avgScore >= 80 ? "#10b981" : avgScore >= 60 ? "#f59e0b" : avgScore > 0 ? "#ef4444" : undefined,
          }}>
            {completed.length > 0 ? avgScore : "—"}
          </div>
        </div>
        <div className="p-3 rounded-xl border border-border" style={{ backgroundColor: "var(--color-card-bg)" }}>
          <div className="text-xs text-secondary mb-1">Jami vaqt</div>
          <div className="text-xl font-bold">{totalMinutes} daq</div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <Filter size={14} className="text-secondary" />
        <select
          value={filterSalesperson}
          onChange={(e) => setFilterSalesperson(e.target.value)}
          className="px-3 py-1.5 rounded-lg border border-border bg-transparent text-xs focus:outline-none focus:border-accent"
          style={{ color: "var(--text-primary)", backgroundColor: "var(--color-card-bg)" }}
        >
          <option value="">Barcha sotuvchilar</option>
          {salespeople.map((sp) => (
            <option key={sp.id} value={sp.id}>{sp.name}{sp.role === "rop" ? " (ROP)" : ""}</option>
          ))}
        </select>
        <div className="flex gap-1 p-1 rounded-lg border border-border" style={{ backgroundColor: "var(--color-card-bg)" }}>
          {[
            { k: "all", label: "Hammasi" },
            { k: "completed", label: "Topshirilgan" },
            { k: "abandoned", label: "Bekor" },
          ].map((o) => (
            <button
              key={o.k}
              onClick={() => setFilterStatus(o.k as any)}
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                filterStatus === o.k ? "bg-accent !text-white" : "text-secondary hover:opacity-80"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sessions list */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-border p-8 text-center" style={{ backgroundColor: "var(--color-card-bg)" }}>
          <ListChecks size={32} className="mx-auto mb-2 text-secondary/50" />
          <p className="text-sm text-secondary">Natijalar topilmadi</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((h) => (
            <button
              key={h.id}
              onClick={() => h.status === "completed" ? navigate(`/exam/result/${h.id}`) : null}
              className={`w-full text-left p-3 rounded-xl border transition-all flex items-center gap-3 ${
                h.status === "completed" ? "hover:shadow-md cursor-pointer" : "opacity-70 cursor-default"
              }`}
              style={{ borderColor: "var(--color-border)", backgroundColor: "var(--color-card-bg)" }}
            >
              <span className="text-2xl flex-shrink-0">{h.scenario?.icon || "—"}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-sm">{h.salesperson?.name || "—"}</span>
                  {h.salesperson?.role === "rop" && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-500 font-medium">ROP</span>
                  )}
                </div>
                <div className="text-xs text-secondary truncate">
                  {h.scenario?.name || "Imtihon"}
                  {h.clientName ? ` · ${h.clientGender === "female" ? "👩" : "👨"} ${h.clientName}${h.clientAge ? ", " + h.clientAge : ""}` : ""}
                </div>
                <div className="text-[10px] text-secondary mt-0.5">
                  {h.completedAt ? new Date(h.completedAt).toLocaleString("uz-UZ") : (h.startedAt ? new Date(h.startedAt).toLocaleString("uz-UZ") : "—")}
                  {h.duration ? ` · ${Math.round(h.duration / 60)} daq` : ""}
                </div>
              </div>
              {h.status === "completed" ? (
                <div
                  className="text-xl font-bold flex-shrink-0"
                  style={{
                    color: h.overallScore >= 80 ? "#10b981" : h.overallScore >= 60 ? "#f59e0b" : "#ef4444",
                  }}
                >
                  {h.overallScore}
                </div>
              ) : (
                <span className="text-xs px-2 py-0.5 rounded-full bg-red-500/10 text-red-500 font-medium flex-shrink-0">
                  {h.status === "abandoned" ? "Bekor" : "Jarayonda"}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

/* ───── ADMIN VIEW ───── */
const AdminExamView: React.FC = () => {
  const [tab, setTab] = useState<"assign" | "results" | "company-test">("assign");
  const [managers, setManagers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = () => {
    setLoading(true);
    examAdminService.getManagers()
      .then((m) => setManagers(m))
      .catch(() => setManagers([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadData(); }, []);

  const unassign = async (managerId: string) => {
    try {
      await examAdminService.unassign(managerId);
      loadData();
    } catch { /* noop */ }
  };

  const [busyMgr, setBusyMgr] = useState<string | null>(null);
  // AI imtihon preview modal — AI tanlovini admin ko'radi, "Tasdiqlash" yoki
  // "Qayta tanla" bosadi. Manual o'zgartirish yo'q.
  const [aiPreview, setAiPreview] = useState<{
    managerId: string;
    managerName: string;
    scenarioName: string;
    scenarioIcon: string;
    scenarioDifficulty: string;
    clientAge: number;
    clientGender: "male" | "female";
    clientName: string;
    reason: string;
  } | null>(null);
  const [aiPicking, setAiPicking] = useState(false);

  const runAiAndPreview = async (managerId: string, managerName: string) => {
    setAiPicking(true);
    try {
      const r = await examAdminService.assignAuto(managerId);
      setAiPreview({
        managerId,
        managerName,
        scenarioName: r.scenario.name,
        scenarioIcon: r.scenario.icon,
        scenarioDifficulty: r.scenario.difficulty,
        clientAge: r.clientAge,
        clientGender: r.clientGender,
        clientName: r.clientName,
        reason: r.reason,
      });
    } catch (e: any) {
      alert(e?.response?.data?.error || "AI tanlovida xatolik");
    } finally {
      setAiPicking(false);
    }
  };

  const assignAiDirect = (managerId: string, managerName: string) => {
    runAiAndPreview(managerId, managerName);
  };

  const confirmAiAssign = () => {
    setAiPreview(null);
    loadData();
  };

  // Kompaniya testi — modalsiz, faqat test rejimi yoqiladi.
  const assignCompanyTestDirect = async (managerId: string) => {
    try {
      setBusyMgr(managerId);
      await examAdminService.assignCompanyTest(managerId);
      loadData();
    } catch (e: any) {
      alert(e?.response?.data?.error || "Tayinlashda xatolik");
    } finally {
      setBusyMgr(null);
    }
  };

  if (loading) {
    return (
      <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-5">
        <div className="space-y-2">
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-3 w-2/3" />
        </div>
        <Skeleton className="h-10 w-48" rounded="xl" />
        <div className="grid grid-cols-3 gap-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="p-4 rounded-xl border border-border space-y-2"
              style={{ backgroundColor: "var(--color-card-bg)" }}
            >
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-6 w-12" />
            </div>
          ))}
        </div>
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-16 w-full" rounded="xl" />
          ))}
        </div>
      </div>
    );
  }

  const assignedCount = managers.filter((m) => m.pendingExam || m.examEnabled).length;

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto">
      <div className="mb-4">
        <h1 className="text-2xl md:text-3xl font-bold mb-1 flex items-center gap-2">
          <Mic size={28} className="text-red-500" /> Imtihon boshqaruvi
        </h1>
        <p className="text-sm text-secondary">
          Har bir sotuvchiga imtihon tayinlang va natijalarni ko'ring
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 rounded-xl border border-border mb-5 w-full sm:w-fit" style={{ backgroundColor: "var(--color-card-bg)" }}>
        <button
          onClick={() => setTab("assign")}
          className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
            tab === "assign" ? "bg-accent !text-white" : "text-secondary hover:opacity-80"
          }`}
        >
          <UserPlus size={14} /> Tayinlash
        </button>
        <button
          onClick={() => setTab("results")}
          className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
            tab === "results" ? "bg-accent !text-white" : "text-secondary hover:opacity-80"
          }`}
        >
          <ListChecks size={14} /> Natijalar
        </button>
        <button
          onClick={() => setTab("company-test")}
          className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
            tab === "company-test" ? "bg-accent !text-white" : "text-secondary hover:opacity-80"
          }`}
        >
          <Sparkles size={14} /> Kompaniya testi
        </button>
      </div>

      {tab === "company-test" ? (
        <CompanyTestAdminView />
      ) : tab === "results" ? (
        <AllResultsView />
      ) : (
      <>
      {/* Stats */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        <div className="p-3 md:p-4 rounded-xl border border-border" style={{ backgroundColor: "var(--color-card-bg)" }}>
          <div className="flex items-center gap-2 text-xs text-secondary mb-1">
            <Users size={14} /> Jami sotuvchilar
          </div>
          <div className="text-xl font-bold">{managers.length}</div>
        </div>
        <div className="p-3 md:p-4 rounded-xl border border-border" style={{ backgroundColor: "var(--color-card-bg)" }}>
          <div className="flex items-center gap-2 text-xs text-secondary mb-1">
            <UserPlus size={14} /> Tayinlangan
          </div>
          <div className="text-xl font-bold text-green-500">{assignedCount}</div>
        </div>
        <div className="p-3 md:p-4 rounded-xl border border-border" style={{ backgroundColor: "var(--color-card-bg)" }}>
          <div className="flex items-center gap-2 text-xs text-secondary mb-1">
            <Trophy size={14} /> O'rtacha ball
          </div>
          <div className="text-xl font-bold">
            {managers.filter((m) => m.stats?.averageScore).length > 0
              ? Math.round(
                  managers
                    .filter((m) => m.stats?.averageScore)
                    .reduce((s, m) => s + m.stats.averageScore, 0) /
                    managers.filter((m) => m.stats?.averageScore).length
                )
              : "—"}
          </div>
        </div>
      </div>

      {/* Mobile cards */}
      <div className="md:hidden space-y-2">
        {managers.map((m) => (
          <div key={m.id} className="rounded-xl border border-border p-3" style={{ backgroundColor: "var(--color-card-bg)" }}>
            <div className="flex items-start justify-between gap-3 mb-2">
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm" style={{ color: "var(--text-primary)" }}>{m.name}</div>
                <div className="text-xs text-secondary">{m.role} · {m.stats?.completedExams || 0} imtihon · {m.stats?.averageScore ? Math.round(m.stats.averageScore) + " ball" : "—"}</div>
              </div>
            </div>
            {m.pendingExam ? (
              <div className="rounded-lg border border-green-500/30 bg-green-500/5 p-2 mb-2">
                <div className="flex items-center gap-2 text-xs">
                  <span>{m.pendingExam.scenario?.icon || "🪄"}</span>
                  <span className="font-medium flex-1 truncate">
                    {m.pendingExam.scenario?.name || "AI imtihon"}
                  </span>
                </div>
                <div className="text-[10px] text-secondary mt-0.5">
                  {m.pendingExam.gender === "female" ? "👩" : "👨"} {m.pendingExam.name || "—"}
                  {m.pendingExam.age ? `, ${m.pendingExam.age}` : ""}
                </div>
              </div>
            ) : m.examEnabled ? (
              <div className="rounded-lg border border-purple-500/30 bg-purple-500/5 p-2 mb-2 flex items-center gap-2 text-xs">
                <Sparkles size={12} className="text-purple-500" />
                <span className="font-medium">Kompaniya testi</span>
              </div>
            ) : (
              <div className="text-xs text-secondary mb-2">Imtihon tayinlanmagan</div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => assignAiDirect(m.id, m.name)}
                disabled={busyMgr === m.id}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white disabled:opacity-50 flex items-center justify-center gap-1"
                style={{ background: "linear-gradient(135deg, #8b5cf6, #3b5ef5)" }}
              >
                <Sparkles size={12} /> AI imtihon
              </button>
              <button
                onClick={() => assignCompanyTestDirect(m.id)}
                disabled={busyMgr === m.id}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border-2 border-purple-500 text-purple-500 hover:bg-purple-500/10 disabled:opacity-50 flex items-center justify-center gap-1"
              >
                <ListChecks size={12} /> Kompaniya testi
              </button>
            </div>
            {(m.pendingExam || m.examEnabled) && (
              <button
                onClick={() => unassign(m.id)}
                className="mt-2 w-full px-3 py-1 rounded-lg text-[11px] font-medium border border-red-500/30 text-red-500 hover:bg-red-500/10 transition-colors flex items-center justify-center gap-1"
              >
                <Trash2 size={11} /> Bekor qilish
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Desktop table */}
      <div className="hidden md:block rounded-xl border border-border overflow-hidden" style={{ backgroundColor: "var(--color-card-bg)" }}>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 px-4 text-sm text-secondary font-medium">Sotuvchi</th>
                <th className="text-left py-3 px-4 text-sm text-secondary font-medium">Tayinlangan imtihon</th>
                <th className="text-center py-3 px-4 text-sm text-secondary font-medium">Imtihonlar</th>
                <th className="text-center py-3 px-4 text-sm text-secondary font-medium">O'rtacha</th>
                <th className="text-right py-3 px-4 text-sm text-secondary font-medium">Amallar</th>
              </tr>
            </thead>
            <tbody>
              {managers.map((m) => (
                <tr key={m.id} className="border-b border-border/50 hover:bg-accent/5 transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-medium">{m.name}</div>
                    <div className="text-xs text-secondary">{m.role}</div>
                  </td>
                  <td className="py-3 px-4">
                    {m.pendingExam ? (
                      <div className="flex items-center gap-2">
                        <span className="text-lg">{m.pendingExam.scenario?.icon || "🪄"}</span>
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">
                            {m.pendingExam.scenario?.name || "AI imtihon"}
                          </div>
                          <div className="text-[11px] text-secondary">
                            {m.pendingExam.gender === "female" ? "👩" : "👨"} {m.pendingExam.name || "—"}
                            {m.pendingExam.age ? `, ${m.pendingExam.age}` : ""}
                          </div>
                        </div>
                      </div>
                    ) : m.examEnabled ? (
                      <div className="flex items-center gap-2 text-purple-500">
                        <Sparkles size={14} />
                        <span className="text-sm font-medium">Kompaniya testi</span>
                      </div>
                    ) : (
                      <span className="text-xs text-secondary">—</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-center text-secondary">{m.stats?.completedExams || 0}</td>
                  <td className="py-3 px-4 text-center">
                    {m.stats?.averageScore ? (
                      <Badge variant={m.stats.averageScore >= 80 ? "success" : m.stats.averageScore >= 60 ? "warning" : "danger"}>
                        {Math.round(m.stats.averageScore)}
                      </Badge>
                    ) : <span className="text-secondary">—</span>}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => assignAiDirect(m.id, m.name)}
                        disabled={busyMgr === m.id}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white disabled:opacity-50 flex items-center gap-1"
                        style={{ background: "linear-gradient(135deg, #8b5cf6, #3b5ef5)" }}
                        title="AI imtihon tayinlash (AI scenariy + persona o'zi tanlaydi)"
                      >
                        <Sparkles size={12} /> AI
                      </button>
                      <button
                        onClick={() => assignCompanyTestDirect(m.id)}
                        disabled={busyMgr === m.id}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border-2 border-purple-500 text-purple-500 hover:bg-purple-500/10 disabled:opacity-50 flex items-center gap-1"
                        title="Kompaniya testi tayinlash"
                      >
                        <ListChecks size={12} /> Test
                      </button>
                      {(m.pendingExam || m.examEnabled) && (
                        <button
                          onClick={() => unassign(m.id)}
                          className="p-1.5 rounded-lg border border-red-500/30 text-red-500 hover:bg-red-500/10 transition-colors"
                          title="Bekor qilish"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}

      {/* AI imtihon preview modal — admin tasdiqlaydi yoki AI'ga qayta tanlatadi */}
      {aiPreview && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div
            className="rounded-2xl shadow-xl max-w-md w-full p-6 relative border border-border"
            style={{ backgroundColor: "var(--color-card-bg)" }}
          >
            <button
              onClick={() => setAiPreview(null)}
              disabled={aiPicking}
              className="absolute top-3 right-3 text-secondary hover:opacity-70 transition-colors disabled:opacity-30"
            >
              <X size={20} />
            </button>

            <div className="mb-4">
              <h3 className="font-semibold text-lg flex items-center gap-2">
                <Sparkles size={18} className="text-purple-500" /> AI imtihon
              </h3>
              <p className="text-xs text-secondary">{aiPreview.managerName} uchun</p>
            </div>

            <div
              className="rounded-xl p-4 border-2 mb-4"
              style={{
                borderColor: "#a78bfa",
                background: "linear-gradient(135deg, #f5f3ff 0%, #eff6ff 100%)",
              }}
            >
              <div className="flex items-start gap-3 mb-3">
                <div className="text-3xl">{aiPreview.scenarioIcon}</div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <h4 className="font-bold text-sm" style={{ color: "#5b21b6" }}>
                      {aiPreview.scenarioName}
                    </h4>
                    <span
                      className="text-[10px] px-1.5 py-0.5 rounded-full font-medium"
                      style={{
                        backgroundColor: `${difficultyColors[aiPreview.scenarioDifficulty]}20`,
                        color: difficultyColors[aiPreview.scenarioDifficulty],
                      }}
                    >
                      {difficultyLabels[aiPreview.scenarioDifficulty]}
                    </span>
                  </div>
                  <div className="text-xs" style={{ color: "#6d28d9" }}>
                    {aiPreview.clientGender === "female" ? "👩" : "👨"}{" "}
                    {aiPreview.clientName}, {aiPreview.clientAge} yosh
                  </div>
                </div>
              </div>
              {aiPreview.reason && (
                <div className="text-[11px] pt-3 border-t border-purple-200" style={{ color: "#7c3aed" }}>
                  <span className="font-semibold">AI sababi: </span>
                  {aiPreview.reason}
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => runAiAndPreview(aiPreview.managerId, aiPreview.managerName)}
                disabled={aiPicking}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium border-2 border-purple-300 text-purple-700 hover:bg-purple-50 transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                <RefreshCw size={14} className={aiPicking ? "animate-spin" : ""} />
                {aiPicking ? "Tanlamoqda..." : "Qayta tanla"}
              </button>
              <button
                type="button"
                onClick={confirmAiAssign}
                disabled={aiPicking}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-50 flex items-center justify-center gap-1.5"
                style={{ background: "linear-gradient(135deg, #8b5cf6, #3b5ef5)" }}
              >
                <CheckCircle2 size={14} /> Tasdiqlash
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ───── MANAGER/SOTUVCHI VIEW ───── */
const ManagerExamView: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const navigate = useNavigate();
  const { managerUser } = useAuth();
  const [pending, setPending] = useState<any>(null);
  const [examEnabled, setExamEnabled] = useState(false);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);

  useEffect(() => {
    // ROP uchun backend barcha natijalarni qaytaradi — shuning uchun embedded
    // rejimida faqat o'z natijalarimizni so'raymiz.
    const mySalespersonId = embedded ? managerUser?.id : undefined;
    Promise.all([
      voiceExamService.getPending().catch(() => ({ examEnabled: false, pending: null })),
      voiceExamService.history(mySalespersonId).catch(() => []),
    ])
      .then(([p, h]) => {
        setPending(p.pending);
        setExamEnabled(p.examEnabled);
        setHistory(h);
      })
      .finally(() => setLoading(false));
  }, [embedded, managerUser?.id]);

  const startExam = async () => {
    try {
      setStarting(true);
      const data = await voiceExamService.start();
      sessionStorage.setItem(`exam-${data.sessionId}`, JSON.stringify(data));
      navigate(`/exam/session/${data.sessionId}`);
    } catch (e: any) {
      setErrorModal(e?.response?.data?.error || "Imtihonni boshlashda xatolik");
    } finally {
      setStarting(false);
    }
  };

  if (loading) {
    return (
      <div className={embedded ? "space-y-5" : "p-4 md:p-6 space-y-5"}>
        {!embedded && (
          <div className="space-y-2">
            <Skeleton className="h-8 w-1/3" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="p-4 rounded-xl border border-border space-y-2"
              style={{ backgroundColor: "var(--color-card-bg)" }}
            >
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-7 w-20" />
            </div>
          ))}
        </div>
        <div
          className="p-6 rounded-xl border border-border space-y-3"
          style={{ backgroundColor: "var(--color-card-bg)" }}
        >
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-3/4" />
          <Skeleton className="h-10 w-32 mt-2" rounded="xl" />
        </div>
      </div>
    );
  }

  const completedCount = history.filter((h) => h.status === "completed").length;
  const avgScore =
    completedCount > 0
      ? Math.round(
          history
            .filter((h) => h.status === "completed" && h.overallScore)
            .reduce((a, b) => a + (b.overallScore || 0), 0) / completedCount
        )
      : 0;

  const content = (
    <>
      {!embedded && (
        <div className="mb-6">
          <h1 className="text-2xl md:text-3xl font-bold mb-1 flex items-center gap-2">
            <Mic size={28} className="text-red-500" /> Ovozli Imtihon
          </h1>
          <p className="text-sm text-secondary">
            AI mijoz bilan gaplashib o'z ko'nikmalaringizni sinab ko'ring
          </p>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 md:gap-4 mb-6">
        <div className="p-3 md:p-4 rounded-xl border border-border" style={{ backgroundColor: "var(--color-card-bg)" }}>
          <div className="flex items-center gap-2 text-xs text-secondary mb-1">
            <Trophy size={14} /> Imtihonlar
          </div>
          <div className="text-xl md:text-2xl font-bold">{completedCount}</div>
        </div>
        <div className="p-3 md:p-4 rounded-xl border border-border" style={{ backgroundColor: "var(--color-card-bg)" }}>
          <div className="flex items-center gap-2 text-xs text-secondary mb-1">
            <TrendingUp size={14} /> O'rtacha ball
          </div>
          <div className="text-xl md:text-2xl font-bold">{avgScore}/100</div>
        </div>
        <div className="p-3 md:p-4 rounded-xl border border-border" style={{ backgroundColor: "var(--color-card-bg)" }}>
          <div className="flex items-center gap-2 text-xs text-secondary mb-1">
            <Clock size={14} /> Oxirgi
          </div>
          <div className="text-lg md:text-2xl font-bold">
            {history[0]?.completedAt
              ? new Date(history[0].completedAt).toLocaleDateString("uz-UZ", { day: "2-digit", month: "2-digit" })
              : "—"}
          </div>
        </div>
      </div>

      {/* Assigned exam card */}
      <div className="mb-6">
        <h2 className="text-lg font-semibold mb-3">Sizga tayinlangan imtihon</h2>
        {!examEnabled ? (
          <div className="rounded-xl border border-border p-6 text-center" style={{ backgroundColor: "var(--color-card-bg)" }}>
            <AlertTriangle size={32} className="mx-auto mb-2 text-amber-500" />
            <p className="text-sm text-secondary">
              Imtihon sizga hali ochilmagan. Rahbaringiz bilan bog'laning.
            </p>
          </div>
        ) : pending ? (
          <div className="rounded-xl border border-accent/30 p-5" style={{ backgroundColor: "var(--color-card-bg)" }}>
            <div className="flex items-start gap-4 mb-4">
              <div className="text-4xl">{pending.scenario.icon}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <h3 className="font-semibold text-lg">{pending.scenario.name}</h3>
                  <span
                    className="text-xs px-2 py-0.5 rounded-full font-medium"
                    style={{
                      backgroundColor: `${difficultyColors[pending.scenario.difficulty]}20`,
                      color: difficultyColors[pending.scenario.difficulty],
                    }}
                  >
                    {difficultyLabels[pending.scenario.difficulty]}
                  </span>
                </div>
                <p className="text-sm text-secondary mb-3">{pending.scenario.description}</p>
                <div className="flex items-center gap-3 text-xs text-secondary flex-wrap">
                  <span className="flex items-center gap-1">
                    <span className="text-base">{pending.gender === "female" ? "👩" : "👨"}</span>
                    <span className="font-medium text-primary">
                      {pending.name || "Mijoz"}
                      {pending.age ? `, ${pending.age} yosh` : ""}
                    </span>
                  </span>
                </div>
              </div>
            </div>
            <p className="text-xs text-secondary mb-3 text-center">
              Sizga AI imtihon tayinlangan — Mijoz bilan ovozli suhbat
            </p>
            <button
              onClick={startExam}
              disabled={starting}
              className="w-full rounded-xl p-4 border-2 text-left transition-all hover:shadow-md disabled:opacity-60"
              style={{
                borderColor: "#3b5ef5",
                background: "linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)",
              }}
            >
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white" style={{ backgroundColor: "#3b5ef5" }}>
                  <Mic size={16} />
                </div>
                <span className="text-[10px] uppercase tracking-wider font-bold text-blue-700">AI imtihon</span>
              </div>
              <h4 className="font-bold text-sm mb-1" style={{ color: "#1e3a8a" }}>AI Suhbat</h4>
              <p className="text-[11px] mb-3" style={{ color: "#1e40af" }}>
                AI mijoz bilan ovozli suhbat — sotuv ko'nikmangiz baholanadi
              </p>
              <div className="flex items-center gap-1 text-xs font-semibold" style={{ color: "#3b5ef5" }}>
                <Play size={12} /> {starting ? "Boshlanmoqda..." : "Boshlash"}
              </div>
            </button>
          </div>
        ) : (
          // examEnabled=true, lekin AI scenariy tayinlanmagan — Kompaniya testi rejimi
          <div className="rounded-xl border border-purple-500/30 p-5" style={{ backgroundColor: "var(--color-card-bg)" }}>
            <p className="text-xs text-secondary mb-3 text-center">
              Sizga Kompaniya testi tayinlangan
            </p>
            <button
              onClick={() => navigate("/exam/company-test")}
              className="w-full rounded-xl p-4 border-2 text-left transition-all hover:shadow-md"
              style={{
                borderColor: "#8b5cf6",
                background: "linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%)",
              }}
            >
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white" style={{ backgroundColor: "#8b5cf6" }}>
                  <ListChecks size={16} />
                </div>
                <span className="text-[10px] uppercase tracking-wider font-bold text-purple-700">Kompaniya testi</span>
              </div>
              <h4 className="font-bold text-sm mb-1" style={{ color: "#5b21b6" }}>15 ta savol</h4>
              <p className="text-[11px] mb-3" style={{ color: "#6d28d9" }}>
                Kompaniya bilimi bo'yicha test · 85% pass
              </p>
              <div className="flex items-center gap-1 text-xs font-semibold" style={{ color: "#8b5cf6" }}>
                <Play size={12} /> Boshlash
              </div>
            </button>
          </div>
        )}
      </div>

      {/* Recent history */}
      {history.length > 0 && (
        <div className="mt-8">
          <h2 className="text-lg font-semibold mb-3">Oxirgi imtihonlar</h2>
          <div className="space-y-2">
            {history.slice(0, 5).map((h: any) => (
              <button
                key={h.id}
                onClick={() => h.status === "completed" ? navigate(`/exam/result/${h.id}`) : null}
                className={`w-full text-left p-3 rounded-lg border transition-all flex items-center gap-3 ${
                  h.status === "completed" ? "hover:shadow-md cursor-pointer" : "opacity-70 cursor-default"
                }`}
                style={{ borderColor: "var(--color-border)", backgroundColor: "var(--color-card-bg)" }}
              >
                <span className="text-2xl">{h.scenario?.icon || "—"}</span>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm">{h.scenario?.name || "Imtihon"}</div>
                  <div className="text-xs text-secondary">
                    {h.completedAt ? new Date(h.completedAt).toLocaleString("uz-UZ") : "—"}
                  </div>
                </div>
                {h.status === "completed" ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs px-2 py-0.5 rounded-full bg-green-500/10 text-green-500 font-medium">
                      Topshirildi
                    </span>
                    <div
                      className="text-xl font-bold"
                      style={{
                        color: h.overallScore >= 80 ? "#10b981" : h.overallScore >= 60 ? "#f59e0b" : "#ef4444",
                      }}
                    >
                      {h.overallScore}
                    </div>
                  </div>
                ) : (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-red-500/10 text-red-500 font-medium">
                    {h.status === "abandoned" ? "Bekor qilindi" : "Topshirilmadi"}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Error Modal */}
      {errorModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="rounded-2xl shadow-xl max-w-sm w-full p-6 relative border border-border" style={{ backgroundColor: "var(--color-card-bg)" }}>
            <button
              onClick={() => setErrorModal(null)}
              className="absolute top-3 right-3 text-secondary hover:opacity-70 transition-colors"
            >
              <X size={20} />
            </button>
            <div className="flex flex-col items-center text-center gap-3">
              <div className="w-12 h-12 rounded-full bg-amber-500/10 flex items-center justify-center">
                <AlertTriangle size={24} className="text-amber-500" />
              </div>
              <h3 className="text-lg font-semibold">Diqqat</h3>
              <p className="text-sm text-secondary">{errorModal}</p>
              <button
                onClick={() => setErrorModal(null)}
                className="mt-2 px-6 py-2 bg-accent rounded-xl text-sm font-medium hover:opacity-90 transition-opacity"
                style={{ color: "#ffffff" }}
              >
                Tushundim
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  if (embedded) return content;
  return <div className="p-4 md:p-6 max-w-3xl mx-auto">{content}</div>;
};

/* ───── ROP VIEW: o'z imtihoni + barcha natijalar tabi ───── */
const RopExamView: React.FC = () => {
  const [tab, setTab] = useState<"mine" | "results">("mine");
  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto">
      <div className="mb-4">
        <h1 className="text-2xl md:text-3xl font-bold mb-1 flex items-center gap-2">
          <Mic size={28} className="text-red-500" /> Imtihon
        </h1>
        <p className="text-sm text-secondary">O'z imtihonlaringiz va barcha sotuvchilar natijalari</p>
      </div>
      <div className="flex gap-1 p-1 rounded-xl border border-border mb-5 w-full sm:w-fit" style={{ backgroundColor: "var(--color-card-bg)" }}>
        <button
          onClick={() => setTab("mine")}
          className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
            tab === "mine" ? "bg-accent !text-white" : "text-secondary hover:opacity-80"
          }`}
        >
          <Play size={14} /> Mening imtihonim
        </button>
        <button
          onClick={() => setTab("results")}
          className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
            tab === "results" ? "bg-accent !text-white" : "text-secondary hover:opacity-80"
          }`}
        >
          <ListChecks size={14} /> Barcha natijalar
        </button>
      </div>
      {tab === "mine" ? <ManagerExamView embedded /> : <AllResultsView />}
    </div>
  );
};

/* ───── MAIN: role bo'yicha tanlash ───── */
const ExamHomePage: React.FC = () => {
  const { userRole, managerUser } = useAuth();
  if (userRole === "company") return <AdminExamView />;
  if (managerUser?.role === "rop") return <RopExamView />;
  return <ManagerExamView />;
};

export default ExamHomePage;
