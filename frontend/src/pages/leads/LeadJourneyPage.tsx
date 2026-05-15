import React, { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, Phone, Calendar, Clock, TrendingUp, TrendingDown, Minus,
  AlertTriangle, CheckCircle, Target, GitBranch, User, ArrowRightLeft,
} from "lucide-react";
import toast from "react-hot-toast";
import Card from "../../components/ui/Card";
import Skeleton from "../../components/ui/Skeleton";
import { leadsService } from "../../services/leads.service";
import { managersService } from "../../services/managers.service";
import { useAuth } from "../../store/authStore";

const sentimentConfig = {
  positive: { color: "#2fcc6e", bg: "rgba(47,204,110,0.1)", label: "Ijobiy", emoji: "😊" },
  neutral: { color: "#6b7280", bg: "rgba(107,114,128,0.1)", label: "Neytral", emoji: "😐" },
  negative: { color: "#e64545", bg: "rgba(230,69,69,0.1)", label: "Salbiy", emoji: "😞" },
};

const trajectoryIcon = (t: "improving" | "stable" | "declining") => {
  if (t === "improving") return <TrendingUp size={18} style={{ color: "#2fcc6e" }} />;
  if (t === "declining") return <TrendingDown size={18} style={{ color: "#e64545" }} />;
  return <Minus size={18} style={{ color: "#6b7280" }} />;
};

const riskConfig = {
  low: { color: "#2fcc6e", label: "Past xavf" },
  medium: { color: "#e6a020", label: "O'rta xavf" },
  high: { color: "#e64545", label: "Yuqori xavf" },
};

// EDIT-032 — Assignment result statusi uchun rang/label
const assignmentResultConfig: Record<
  string,
  { color: string; label: string; bg: string }
> = {
  won: { color: "#2fcc6e", label: "Yopildi", bg: "rgba(47,204,110,0.15)" },
  lost: { color: "#e64545", label: "Yo'qotildi", bg: "rgba(230,69,69,0.15)" },
  transferred: {
    color: "#3b5ef5",
    label: "O'tkazildi",
    bg: "rgba(59,94,245,0.15)",
  },
  in_progress: {
    color: "#e6a020",
    label: "Jarayonda",
    bg: "rgba(230,160,32,0.15)",
  },
};

const LeadJourneyPage: React.FC = () => {
  const { leadId } = useParams<{ leadId: string }>();
  const { userRole } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = userRole === "company";

  const [reassignOpen, setReassignOpen] = useState(false);
  const [newManagerId, setNewManagerId] = useState("");
  const [reassignReason, setReassignReason] = useState("Manual");
  const [reassignNote, setReassignNote] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["lead-journey", leadId],
    queryFn: () => leadsService.getJourney(leadId!),
    enabled: !!leadId,
  });

  // EDIT-032 — Re-assign uchun menejer ro'yxati
  const { data: managers } = useQuery({
    queryKey: ["managers"],
    queryFn: managersService.getAll,
    enabled: isAdmin && reassignOpen,
  });

  const reassignMutation = useMutation({
    mutationFn: () =>
      leadsService.reassign(leadId!, {
        managerId: newManagerId,
        pipelineName: data?.pipelineName || undefined,
        reason: reassignReason,
        note: reassignNote || undefined,
      }),
    onSuccess: () => {
      toast.success("Lid qayta tayinlandi");
      setReassignOpen(false);
      setNewManagerId("");
      setReassignNote("");
      queryClient.invalidateQueries({ queryKey: ["lead-journey", leadId] });
    },
    onError: () => toast.error("Qayta tayinlashda xatolik"),
  });

  if (isLoading) {
    return (
      <div className="px-4 md:px-6 py-4 space-y-4 max-w-7xl mx-auto">
        <Skeleton className="h-12 rounded-xl" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 space-y-3">
            <Skeleton className="h-32 rounded-xl" />
            <Skeleton className="h-32 rounded-xl" />
          </div>
          <Skeleton className="h-96 rounded-xl" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="px-4 md:px-6 py-4 max-w-7xl mx-auto">
        <Card>
          <div className="py-12 text-center">
            <AlertTriangle size={32} className="mx-auto mb-2 text-secondary opacity-40" />
            <p className="text-secondary">Lead topilmadi yoki qo'ng'iroqlar yo'q</p>
            <Link to="/audio" className="text-accent mt-4 inline-block hover:underline">
              ← Audio
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const risk = riskConfig[data.aiSummary.riskLevel];

  return (
    <div className="px-4 md:px-6 py-4 space-y-4 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 flex-wrap">
        <Link
          to="/audio"
          className="flex items-center gap-1 text-sm text-secondary hover:text-primary transition-colors"
        >
          <ArrowLeft size={16} /> Audio
        </Link>
      </div>

      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: "rgba(59,94,245,0.15)" }}
          >
            <Phone size={22} style={{ color: "#3b5ef5" }} />
          </div>
          <div>
            <h1 className="text-xl font-bold" style={{ color: "var(--text-primary)" }}>
              {data.clientPhone || "Nomalum mijoz"}
            </h1>
            <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
              Lead #{data.leadId} · {data.totalCalls} ta qo'ng'iroq
              {data.pipelineName && ` · ${data.pipelineName}`}
            </p>
          </div>
        </div>

        {data.isSale && (
          <div
            className="px-3 py-2 rounded-lg flex items-center gap-2"
            style={{ backgroundColor: "rgba(47,204,110,0.15)", color: "#2fcc6e" }}
          >
            <CheckCircle size={18} />
            <span className="font-semibold text-sm">
              Sotildi{data.saleAmount ? ` · ${data.saleAmount.toLocaleString()}` : ""}
            </span>
          </div>
        )}
      </div>

      {/* AI Summary — top */}
      <Card className="border-l-4" >
        <div className="flex items-start gap-3 mb-4">
          <div
            className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ backgroundColor: risk.color + "22" }}
          >
            <Target size={18} style={{ color: risk.color }} />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <h3 className="font-semibold" style={{ color: "var(--text-primary)" }}>
                🤖 AI Xulosa
              </h3>
              <span
                className="text-xs font-semibold px-2 py-0.5 rounded-full"
                style={{ backgroundColor: risk.color + "22", color: risk.color }}
              >
                {risk.label}
              </span>
              <div className="flex items-center gap-1 text-xs" style={{ color: "var(--text-secondary)" }}>
                {trajectoryIcon(data.sentimentTrajectory)}
                <span>
                  {data.sentimentTrajectory === "improving"
                    ? "Yaxshilanmoqda"
                    : data.sentimentTrajectory === "declining"
                    ? "Sovib bormoqda"
                    : "Barqaror"}
                </span>
              </div>
            </div>

            <div className="space-y-2 text-sm">
              <div>
                <span className="font-semibold" style={{ color: "var(--text-secondary)" }}>Mijoz nima xohlayapti: </span>
                <span style={{ color: "var(--text-primary)" }}>{data.aiSummary.whatClientWants}</span>
              </div>
              <div>
                <span className="font-semibold" style={{ color: "var(--text-secondary)" }}>Hozirgi holat: </span>
                <span style={{ color: "var(--text-primary)" }}>{data.aiSummary.currentStatus}</span>
              </div>
              {data.aiSummary.mainObjections.length > 0 && (
                <div>
                  <span className="font-semibold" style={{ color: "var(--text-secondary)" }}>Asosiy e'tirozlar: </span>
                  <span className="inline-flex flex-wrap gap-1">
                    {data.aiSummary.mainObjections.map((o, i) => (
                      <span
                        key={i}
                        className="text-xs px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: "rgba(230,160,32,0.15)", color: "#e6a020" }}
                      >
                        {o}
                      </span>
                    ))}
                  </span>
                </div>
              )}
            </div>

            <div
              className="mt-4 p-3 rounded-lg border"
              style={{ backgroundColor: "rgba(59,94,245,0.1)", borderColor: "rgba(59,94,245,0.3)" }}
            >
              <p className="text-xs font-semibold mb-1" style={{ color: "#3b5ef5" }}>🎯 KEYINGI HARAKAT:</p>
              <p className="text-sm" style={{ color: "var(--text-primary)" }}>{data.aiSummary.nextAction}</p>
            </div>
          </div>
        </div>
      </Card>

      {/* EDIT-032 — Cross-potok Assignment Timeline (Madina misol) */}
      {data.assignments && data.assignments.length > 0 && (
        <Card title="👥 Sotuvchilar va potok tarixi">
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
              {data.assignments.length} ta tayinlash
              {data.assignments.length > 1 && " · cross-potok lid"}
            </p>
            {isAdmin && (
              <button
                onClick={() => setReassignOpen(true)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-accent/10 text-accent hover:bg-accent/20 border border-accent/20 flex items-center gap-1"
              >
                <ArrowRightLeft size={12} />
                Qayta tayinlash
              </button>
            )}
          </div>

          <div className="relative">
            <div
              className="absolute left-4 top-0 bottom-0 w-0.5"
              style={{ backgroundColor: "var(--color-border)" }}
            />
            <div className="space-y-3">
              {data.assignments.map((a, idx) => {
                const result = a.resultStatus || "in_progress";
                const cfg =
                  assignmentResultConfig[result] || assignmentResultConfig.in_progress;
                const startD = a.assignedAt ? new Date(a.assignedAt) : null;
                const endD = a.unassignedAt ? new Date(a.unassignedAt) : null;
                const period =
                  startD && endD
                    ? `${startD.toLocaleDateString("uz-UZ")} → ${endD.toLocaleDateString("uz-UZ")}`
                    : startD
                    ? `${startD.toLocaleDateString("uz-UZ")} — hozir`
                    : "—";
                return (
                  <div key={a.id} className="relative pl-12">
                    <div
                      className="absolute left-2 top-1 w-4 h-4 rounded-full border-2 flex items-center justify-center"
                      style={{
                        backgroundColor: cfg.color,
                        borderColor: "var(--color-bg)",
                      }}
                    >
                      <span className="text-[10px] font-bold text-white">
                        {idx + 1}
                      </span>
                    </div>
                    <div
                      className="p-3 rounded-lg border"
                      style={{
                        backgroundColor: "var(--color-bg)",
                        borderColor: "var(--color-border)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                        <div className="flex items-center gap-2">
                          <User size={14} style={{ color: "var(--text-secondary)" }} />
                          <span
                            className="text-sm font-semibold"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {a.managerName || "Noma'lum sotuvchi"}
                          </span>
                          {a.pipelineName && (
                            <>
                              <span
                                className="text-xs"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                ·
                              </span>
                              <GitBranch
                                size={12}
                                style={{ color: "var(--text-secondary)" }}
                              />
                              <span
                                className="text-xs"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                {a.pipelineName}
                              </span>
                            </>
                          )}
                        </div>
                        <span
                          className="text-xs font-semibold px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: cfg.bg, color: cfg.color }}
                        >
                          {cfg.label}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div
                          className="text-xs"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {period}
                          {a.reason && (
                            <>
                              {" · "}
                              <span style={{ color: "var(--text-primary)" }}>
                                {a.reason}
                              </span>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-xs">
                          <span style={{ color: "var(--text-secondary)" }}>
                            {a.callsInPeriod} qo'ng'iroq
                          </span>
                          {a.avgScoreInPeriod !== null && (
                            <span
                              className="font-semibold"
                              style={{
                                color:
                                  a.avgScoreInPeriod >= 70
                                    ? "#2fcc6e"
                                    : a.avgScoreInPeriod >= 50
                                    ? "#e6a020"
                                    : "#e64545",
                              }}
                            >
                              {a.avgScoreInPeriod}% ball
                            </span>
                          )}
                        </div>
                      </div>
                      {a.note && (
                        <p
                          className="text-xs mt-2"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {a.note}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      )}

      {/* EDIT-032 — Reassign modal */}
      {reassignOpen && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
          onClick={() => setReassignOpen(false)}
        >
          <div
            className="bg-card border border-border rounded-xl p-5 w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">
                Qayta tayinlash
              </h3>
              <button
                onClick={() => setReassignOpen(false)}
                className="text-secondary hover:text-white"
              >
                ✕
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-secondary mb-1 block">
                  Yangi menejer *
                </label>
                <select
                  value={newManagerId}
                  onChange={(e) => setNewManagerId(e.target.value)}
                  className="w-full bg-primary border border-border rounded-lg px-3 py-2 text-sm text-white"
                >
                  <option value="">— tanlang —</option>
                  {managers?.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-secondary mb-1 block">
                  Sabab
                </label>
                <input
                  type="text"
                  value={reassignReason}
                  onChange={(e) => setReassignReason(e.target.value)}
                  placeholder="Manual"
                  className="w-full bg-primary border border-border rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-secondary mb-1 block">
                  Eslatma
                </label>
                <textarea
                  value={reassignNote}
                  onChange={(e) => setReassignNote(e.target.value)}
                  rows={3}
                  placeholder="Akkaunt ko'chirildi, ..."
                  className="w-full bg-primary border border-border rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => setReassignOpen(false)}
                  className="flex-1 px-3 py-2 text-sm font-medium rounded-lg bg-card border border-border text-secondary hover:text-white"
                >
                  Bekor qilish
                </button>
                <button
                  onClick={() => reassignMutation.mutate()}
                  disabled={!newManagerId || reassignMutation.isPending}
                  className="flex-1 px-3 py-2 text-sm font-medium rounded-lg bg-accent text-white hover:opacity-90 disabled:opacity-50"
                >
                  {reassignMutation.isPending ? "Yuklanmoqda..." : "Tayinlash"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Timeline */}
      <Card title="📅 Qo'ng'iroqlar tarixi">
        <div className="relative">
          <div
            className="absolute left-4 top-0 bottom-0 w-0.5"
            style={{ backgroundColor: "var(--color-border)" }}
          />
          <div className="space-y-4">
            {data.calls.map((c) => {
              const sent = sentimentConfig[c.sentiment];
              return (
                <div key={c.audioFileId} className="relative pl-12">
                  <div
                    className="absolute left-2 top-1 w-4 h-4 rounded-full border-2 flex items-center justify-center"
                    style={{ backgroundColor: sent.color, borderColor: "var(--color-bg)" }}
                  >
                    <div className="w-1.5 h-1.5 rounded-full bg-white" />
                  </div>

                  <Link
                    to={`/audio/${c.audioFileId}`}
                    className="block p-3 rounded-lg border hover:shadow-md transition-all"
                    style={{ backgroundColor: "var(--color-bg)", borderColor: "var(--color-border)" }}
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <Calendar size={14} style={{ color: "var(--text-secondary)" }} />
                        <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                          {c.callDate ? new Date(c.callDate).toLocaleString("uz-UZ") : "—"}
                        </span>
                        {c.duration && (
                          <>
                            <span style={{ color: "var(--text-secondary)" }}>·</span>
                            <Clock size={14} style={{ color: "var(--text-secondary)" }} />
                            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                              {Math.floor(c.duration / 60)}:{String(c.duration % 60).padStart(2, "0")}
                            </span>
                          </>
                        )}
                        <span
                          className="text-xs px-2 py-0.5 rounded-full ml-1"
                          style={{ backgroundColor: sent.bg, color: sent.color }}
                        >
                          {sent.emoji} {sent.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {c.isSale && (
                          <span
                            className="text-xs font-semibold px-2 py-0.5 rounded-full"
                            style={{ backgroundColor: "rgba(47,204,110,0.15)", color: "#2fcc6e" }}
                          >
                            ✅ Sotildi
                          </span>
                        )}
                        {c.score !== null && (
                          <span
                            className="text-xs font-bold"
                            style={{
                              color: c.score >= 70 ? "#2fcc6e" : c.score >= 50 ? "#e6a020" : "#e64545",
                            }}
                          >
                            {c.score}%
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="text-sm line-clamp-2" style={{ color: "var(--text-primary)" }}>
                      {c.summary || "Xulosa yo'q"}
                    </p>

                    <div className="flex items-center justify-between mt-2 flex-wrap gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <span style={{ color: "var(--text-secondary)" }}>{c.managerName || "—"}</span>
                        {c.topObjections.length > 0 && (
                          <>
                            <span style={{ color: "var(--text-secondary)" }}>·</span>
                            {c.topObjections.slice(0, 2).map((o, i) => (
                              <span
                                key={i}
                                className="px-1.5 py-0.5 rounded"
                                style={{
                                  backgroundColor: "rgba(230,160,32,0.15)",
                                  color: "#e6a020",
                                }}
                              >
                                {o.type}
                              </span>
                            ))}
                          </>
                        )}
                      </div>
                      {c.requiresFollowup && (
                        <span
                          className="text-xs font-semibold"
                          style={{ color: c.followupCompleted ? "#2fcc6e" : "#e64545" }}
                        >
                          {c.followupCompleted ? "✅ Follow-up bajarildi" : "🚨 Follow-up kerak"}
                        </span>
                      )}
                    </div>
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </Card>
    </div>
  );
};

export default LeadJourneyPage;
