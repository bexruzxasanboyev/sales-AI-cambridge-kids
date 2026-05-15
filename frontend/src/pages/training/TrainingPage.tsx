/**
 * EDIT-035 — Training mode ("Test sotuvchi") sahifasi.
 *
 * "Bunaqa sotuvchi yo'q-ku, biz kursaklarga (training mode) kiramiz" — yangi
 * menejerni ishga olishdan oldingi amaliy trening. Real mijoz yo'q, lekin
 * sotuvchi audio yuklab audit qiladi.
 *
 * Roli bo'yicha:
 *  - Admin/ROP: barcha session'larni ko'radi, yangi sessiya yarata oladi har kim uchun.
 *  - Sotuvchi: faqat o'zining session'larini ko'radi va o'ziga yaratadi.
 */

import React, { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  GraduationCap,
  Plus,
  Trash2,
  X,
  CheckCircle2,
  Clock,
  PlayCircle,
  Award,
  Pencil,
  UserCheck,
} from "lucide-react";
import Card from "../../components/ui/Card";
import Skeleton from "../../components/ui/Skeleton";
import { trainingService } from "../../services/training.service";
import { managersService } from "../../services/managers.service";
import { useAuth } from "../../store/authStore";
import type {
  TrainingSession,
  TrainingStatus,
  TrainingStatsItem,
} from "../../types";

const SCENARIO_PRESETS = [
  { code: "cold_call", name: "Sovuq qo'ng'iroq (Cold call)" },
  { code: "objection", name: "E'tirozlar bilan ishlash" },
  { code: "price_drop_followup", name: "Narx e'lon qilingandan keyin qayta qo'ng'iroq" },
  { code: "presentation", name: "Mahsulot prezentatsiyasi" },
  { code: "closing", name: "Sotuvni yopish" },
  { code: "callback", name: "Qayta qo'ng'iroq va follow-up" },
  { code: "discovery", name: "Mijozning ehtiyojini aniqlash" },
  { code: "custom", name: "Boshqa (qo'lda kiriting)" },
];

const STATUS_LABEL: Record<TrainingStatus, string> = {
  in_progress: "Jarayonda",
  completed: "Yakunlangan",
  abandoned: "Tashlab ketilgan",
};

const STATUS_COLOR: Record<TrainingStatus, string> = {
  in_progress: "#f59e0b",
  completed: "#22c55e",
  abandoned: "#94a3b8",
};

interface CreateForm {
  managerId: string;
  scenarioCode: string;
  customScenario: string;
  brief: string;
  audioId: string;
}

interface EditForm {
  sessionId: string;
  feedback: string;
  score: string;
  status: TrainingStatus;
}

const TrainingPage: React.FC = () => {
  const qc = useQueryClient();
  const { userRole, managerUser } = useAuth();
  const role = userRole === "company" ? "admin" : managerUser?.role || "sotuvchi";
  const isAdmin = role === "admin" || role === "rop";

  const [statusFilter, setStatusFilter] = useState<TrainingStatus | "all">("all");
  const [managerFilter, setManagerFilter] = useState<string>("all");

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState<CreateForm>({
    managerId: "",
    scenarioCode: "cold_call",
    customScenario: "",
    brief: "",
    audioId: "",
  });

  const [editForm, setEditForm] = useState<EditForm | null>(null);

  // ─── Data ───────────────────────────────────────────────────────────────
  const sessionsQ = useQuery({
    queryKey: ["training-sessions", statusFilter, managerFilter],
    queryFn: () =>
      trainingService.listSessions({
        status: statusFilter === "all" ? undefined : statusFilter,
        managerId: isAdmin && managerFilter !== "all" ? managerFilter : undefined,
        limit: 100,
      }),
  });

  const managersQ = useQuery({
    queryKey: ["managers-for-training"],
    queryFn: () => managersService.getAll(),
    enabled: isAdmin,
  });

  const statsQ = useQuery({
    queryKey: ["training-stats"],
    queryFn: () => trainingService.stats(),
    enabled: isAdmin,
  });

  // ─── Mutations ──────────────────────────────────────────────────────────
  const createMut = useMutation({
    mutationFn: () => {
      const preset = SCENARIO_PRESETS.find((s) => s.code === createForm.scenarioCode);
      const scenarioName =
        createForm.scenarioCode === "custom"
          ? createForm.customScenario.trim()
          : preset?.name || "Trening";
      const code = createForm.scenarioCode === "custom" ? undefined : createForm.scenarioCode;

      return trainingService.createSession({
        managerId: isAdmin ? createForm.managerId || undefined : undefined,
        scenarioName,
        scenarioCode: code,
        brief: createForm.brief.trim() || undefined,
        audioId: createForm.audioId.trim() || undefined,
      });
    },
    onSuccess: () => {
      toast.success("Training session yaratildi");
      setShowCreate(false);
      setCreateForm({
        managerId: "",
        scenarioCode: "cold_call",
        customScenario: "",
        brief: "",
        audioId: "",
      });
      qc.invalidateQueries({ queryKey: ["training-sessions"] });
      qc.invalidateQueries({ queryKey: ["training-stats"] });
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || "Xatolik yuz berdi"),
  });

  const updateMut = useMutation({
    mutationFn: () => {
      if (!editForm) throw new Error("editForm yo'q");
      const score = editForm.score.trim() === "" ? undefined : Number(editForm.score);
      return trainingService.updateSession(editForm.sessionId, {
        feedback: editForm.feedback,
        score: typeof score === "number" && !Number.isNaN(score) ? score : undefined,
        status: editForm.status,
      });
    },
    onSuccess: () => {
      toast.success("Saqlandi");
      setEditForm(null);
      qc.invalidateQueries({ queryKey: ["training-sessions"] });
      qc.invalidateQueries({ queryKey: ["training-stats"] });
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || "Xatolik"),
  });

  const completeMut = useMutation({
    mutationFn: (s: TrainingSession) =>
      trainingService.completeSession(s.id, {}),
    onSuccess: () => {
      toast.success("Yakunlandi");
      qc.invalidateQueries({ queryKey: ["training-sessions"] });
      qc.invalidateQueries({ queryKey: ["training-stats"] });
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => trainingService.deleteSession(id),
    onSuccess: () => {
      toast.success("O'chirildi");
      qc.invalidateQueries({ queryKey: ["training-sessions"] });
      qc.invalidateQueries({ queryKey: ["training-stats"] });
    },
  });

  const sessions = sessionsQ.data || [];
  const managers = managersQ.data || [];
  const stats: TrainingStatsItem[] = statsQ.data || [];

  const sortedStats = useMemo(
    () => [...stats].sort((a, b) => (b.avgScore ?? -1) - (a.avgScore ?? -1)),
    [stats]
  );

  // ─── Render ─────────────────────────────────────────────────────────────
  return (
    <div className="px-4 md:px-6 py-4 space-y-4 max-w-6xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1
            className="text-2xl font-bold flex items-center gap-2"
            style={{ color: "var(--text-primary)" }}
          >
            <GraduationCap size={24} /> Test sotuvchi (Training mode)
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
            Real mijoz emas — amaliy trening. Audio yuklab, audit oling.
          </p>
        </div>

        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium"
          style={{ backgroundColor: "#3b5ef5", color: "#fff" }}
        >
          <Plus size={16} />
          Yangi trening
        </button>
      </div>

      <div className="flex gap-2 flex-wrap text-sm">
        <Link
          to="/exam"
          className="px-3 py-1.5 rounded-lg border transition-colors"
          style={{ borderColor: "var(--color-border)", color: "var(--text-secondary)" }}
        >
          → Imtihon (real ssenariy)
        </Link>
        <Link
          to="/knowledge/articles"
          className="px-3 py-1.5 rounded-lg border transition-colors"
          style={{ borderColor: "var(--color-border)", color: "var(--text-secondary)" }}
        >
          → Knowledge Base
        </Link>
      </div>

      {/* Filters */}
      <Card>
        <div className="flex flex-wrap gap-3 items-center">
          <div className="flex items-center gap-2">
            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
              Status:
            </span>
            {(["all", "in_progress", "completed", "abandoned"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className="px-2.5 py-1 rounded-md text-xs font-medium transition-all"
                style={{
                  background:
                    statusFilter === s ? "var(--ds-primary)" : "transparent",
                  color:
                    statusFilter === s
                      ? "var(--ds-text-inverted)"
                      : "var(--text-secondary)",
                  border:
                    statusFilter === s
                      ? "1px solid var(--ds-primary)"
                      : "1px solid var(--color-border)",
                }}
              >
                {s === "all" ? "Barchasi" : STATUS_LABEL[s as TrainingStatus]}
              </button>
            ))}
          </div>

          {isAdmin && managers.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                Menejer:
              </span>
              <select
                value={managerFilter}
                onChange={(e) => setManagerFilter(e.target.value)}
                className="px-2 py-1 rounded-md text-xs"
                style={{
                  backgroundColor: "var(--color-bg)",
                  borderColor: "var(--color-border)",
                  color: "var(--text-primary)",
                  border: "1px solid var(--color-border)",
                }}
              >
                <option value="all">Barchasi</option>
                {managers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </Card>

      {/* Stats (admin/rop only) */}
      {isAdmin && sortedStats.length > 0 && (
        <Card title="Trening statistikasi" subtitle="Menejerlar bo'yicha umumlashtirilgan natijalar">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 mt-2">
            {sortedStats.map((s) => (
              <div
                key={s.managerId}
                className="rounded-lg p-3 border"
                style={{ borderColor: "var(--color-border)", background: "var(--ds-bg-overlay)" }}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3
                    className="font-semibold text-sm truncate"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {s.managerName}
                  </h3>
                  {s.avgScore !== null && (
                    <span
                      className="text-xs px-2 py-0.5 rounded-md font-bold"
                      style={{ background: "rgba(34,197,94,0.15)", color: "#22c55e" }}
                    >
                      <Award size={12} className="inline mr-1" />
                      {s.avgScore.toFixed(1)}
                    </span>
                  )}
                </div>
                <div className="text-xs mt-2 flex gap-3" style={{ color: "var(--text-secondary)" }}>
                  <span>Jami: {s.total}</span>
                  <span>Yakunlangan: {s.completed}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Sessions list */}
      {sessionsQ.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
      ) : sessions.length === 0 ? (
        <Card>
          <div className="py-12 text-center">
            <GraduationCap
              size={32}
              className="mx-auto mb-2 opacity-40"
              style={{ color: "var(--text-secondary)" }}
            />
            <p className="text-secondary">Hali training session yo'q</p>
            <p className="text-xs mt-2 text-secondary">
              Birinchi treningni boshlash uchun "Yangi trening" tugmasini bosing
            </p>
          </div>
        </Card>
      ) : (
        <div className="space-y-3">
          {sessions.map((s) => (
            <SessionCard
              key={s.id}
              session={s}
              isAdmin={isAdmin}
              onEdit={() =>
                setEditForm({
                  sessionId: s.id,
                  feedback: s.feedback || "",
                  score: s.score !== null && s.score !== undefined ? String(s.score) : "",
                  status: s.status,
                })
              }
              onComplete={() => completeMut.mutate(s)}
              onDelete={() => {
                if (window.confirm(`"${s.scenarioName}" treningini o'chirmoqchimisiz?`)) {
                  deleteMut.mutate(s.id);
                }
              }}
            />
          ))}
        </div>
      )}

      {/* Create modal */}
      {showCreate && (
        <Modal title="Yangi training session" onClose={() => setShowCreate(false)}>
          <div className="space-y-3">
            {isAdmin && (
              <div>
                <label className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                  Sotuvchi (ixtiyoriy — bo'sh bo'lsa o'zingiz uchun)
                </label>
                <select
                  value={createForm.managerId}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, managerId: e.target.value })
                  }
                  className="w-full mt-1 px-3 py-2 rounded-lg border text-sm"
                  style={{
                    backgroundColor: "var(--color-bg)",
                    borderColor: "var(--color-border)",
                    color: "var(--text-primary)",
                  }}
                >
                  <option value="">— Tanlang —</option>
                  {managers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.role || "sotuvchi"})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                Ssenariy
              </label>
              <select
                value={createForm.scenarioCode}
                onChange={(e) =>
                  setCreateForm({ ...createForm, scenarioCode: e.target.value })
                }
                className="w-full mt-1 px-3 py-2 rounded-lg border text-sm"
                style={{
                  backgroundColor: "var(--color-bg)",
                  borderColor: "var(--color-border)",
                  color: "var(--text-primary)",
                }}
              >
                {SCENARIO_PRESETS.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {createForm.scenarioCode === "custom" && (
              <div>
                <label className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                  Ssenariy nomi
                </label>
                <input
                  type="text"
                  value={createForm.customScenario}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, customScenario: e.target.value })
                  }
                  placeholder="Masalan: Premium tarifni tushuntirish"
                  className="w-full mt-1 px-3 py-2 rounded-lg border text-sm"
                  style={{
                    backgroundColor: "var(--color-bg)",
                    borderColor: "var(--color-border)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
            )}

            <div>
              <label className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                Topshiriq (qisqacha brief)
              </label>
              <textarea
                value={createForm.brief}
                onChange={(e) =>
                  setCreateForm({ ...createForm, brief: e.target.value })
                }
                placeholder="Sotuvchiga vazifa: nimani sinash kerak, qaysi e'tirozlarni tushuntirish"
                rows={3}
                className="w-full mt-1 px-3 py-2 rounded-lg border text-sm"
                style={{
                  backgroundColor: "var(--color-bg)",
                  borderColor: "var(--color-border)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div>
              <label className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                Audio ID (ixtiyoriy — yuklangan bo'lsa)
              </label>
              <input
                type="text"
                value={createForm.audioId}
                onChange={(e) =>
                  setCreateForm({ ...createForm, audioId: e.target.value })
                }
                placeholder="audio cuid (keyinroq yangilash mumkin)"
                className="w-full mt-1 px-3 py-2 rounded-lg border text-sm"
                style={{
                  backgroundColor: "var(--color-bg)",
                  borderColor: "var(--color-border)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <button
              onClick={() => createMut.mutate()}
              disabled={
                createMut.isPending ||
                (createForm.scenarioCode === "custom" && !createForm.customScenario.trim())
              }
              className="w-full py-2 rounded-lg font-medium disabled:opacity-50"
              style={{ backgroundColor: "#3b5ef5", color: "#fff" }}
            >
              {createMut.isPending ? "Yaratilmoqda..." : "Yaratish"}
            </button>
          </div>
        </Modal>
      )}

      {/* Edit modal */}
      {editForm && (
        <Modal
          title="Treningni baholash / yangilash"
          onClose={() => setEditForm(null)}
        >
          <div className="space-y-3">
            <div>
              <label className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                Audit fikri (Markdown)
              </label>
              <textarea
                value={editForm.feedback}
                onChange={(e) =>
                  setEditForm({ ...editForm, feedback: e.target.value })
                }
                placeholder="Sotuvchining kuchli va kuchsiz tomonlari, maslahatlar..."
                rows={6}
                className="w-full mt-1 px-3 py-2 rounded-lg border text-sm font-mono"
                style={{
                  backgroundColor: "var(--color-bg)",
                  borderColor: "var(--color-border)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div>
              <label className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                Ball (0..100)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={editForm.score}
                onChange={(e) => setEditForm({ ...editForm, score: e.target.value })}
                className="w-full mt-1 px-3 py-2 rounded-lg border text-sm"
                style={{
                  backgroundColor: "var(--color-bg)",
                  borderColor: "var(--color-border)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div>
              <label className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                Status
              </label>
              <select
                value={editForm.status}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    status: e.target.value as TrainingStatus,
                  })
                }
                className="w-full mt-1 px-3 py-2 rounded-lg border text-sm"
                style={{
                  backgroundColor: "var(--color-bg)",
                  borderColor: "var(--color-border)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="in_progress">Jarayonda</option>
                <option value="completed">Yakunlangan</option>
                <option value="abandoned">Tashlab ketilgan</option>
              </select>
            </div>

            <button
              onClick={() => updateMut.mutate()}
              disabled={updateMut.isPending}
              className="w-full py-2 rounded-lg font-medium disabled:opacity-50"
              style={{ backgroundColor: "#3b5ef5", color: "#fff" }}
            >
              {updateMut.isPending ? "Saqlanmoqda..." : "Saqlash"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
};

// ─── Session card ─────────────────────────────────────────────────────────
const SessionCard: React.FC<{
  session: TrainingSession;
  isAdmin: boolean;
  onEdit: () => void;
  onComplete: () => void;
  onDelete: () => void;
}> = ({ session, isAdmin, onEdit, onComplete, onDelete }) => {
  const statusKey = session.status as TrainingStatus;
  const statusColor = STATUS_COLOR[statusKey] || "#94a3b8";
  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3
              className="font-semibold flex items-center gap-2"
              style={{ color: "var(--text-primary)" }}
            >
              <PlayCircle size={16} style={{ color: "#3b5ef5" }} />
              {session.scenarioName}
            </h3>
            <span
              className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md"
              style={{ background: `${statusColor}20`, color: statusColor }}
            >
              {STATUS_LABEL[statusKey] || session.status}
            </span>
            {session.score !== null && session.score !== undefined && (
              <span
                className="text-xs font-bold px-2 py-0.5 rounded-md"
                style={{ background: "rgba(59,94,245,0.12)", color: "#3b5ef5" }}
              >
                <Award size={12} className="inline mr-1" />
                {session.score.toFixed(1)}
              </span>
            )}
          </div>

          {session.brief && (
            <p
              className="text-sm mt-2 whitespace-pre-wrap"
              style={{ color: "var(--text-secondary)" }}
            >
              <strong>Topshiriq:</strong> {session.brief}
            </p>
          )}

          {session.feedback && (
            <div
              className="text-sm mt-2 whitespace-pre-wrap rounded-md p-2"
              style={{
                background: "var(--ds-bg-overlay)",
                color: "var(--text-primary)",
              }}
            >
              {session.feedback}
            </div>
          )}

          <div
            className="text-xs mt-2 flex flex-wrap gap-3 items-center"
            style={{ color: "var(--text-secondary)" }}
          >
            <span className="flex items-center gap-1">
              <UserCheck size={12} />
              {session.manager?.name || "Noma'lum"}
            </span>
            <span className="flex items-center gap-1">
              <Clock size={12} />
              {new Date(session.startedAt).toLocaleString("uz-UZ")}
            </span>
            {session.completedAt && (
              <span className="flex items-center gap-1">
                <CheckCircle2 size={12} style={{ color: "#22c55e" }} />
                Yakunlangan: {new Date(session.completedAt).toLocaleString("uz-UZ")}
              </span>
            )}
            {session.audioId && (
              <Link
                to={`/audio/${session.audioId}`}
                className="underline"
                style={{ color: "#3b5ef5" }}
              >
                Audio ko'rish
              </Link>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {session.status === "in_progress" && (
            <button
              onClick={onComplete}
              className="p-2 rounded-lg hover:bg-green-500/10 transition-colors"
              style={{ color: "#22c55e" }}
              title="Yakunlash"
            >
              <CheckCircle2 size={16} />
            </button>
          )}
          <button
            onClick={onEdit}
            className="p-2 rounded-lg hover:bg-blue-500/10 transition-colors"
            style={{ color: "#3b5ef5" }}
            title="Baholash / tahrir"
          >
            <Pencil size={16} />
          </button>
          {isAdmin && (
            <button
              onClick={onDelete}
              className="p-2 rounded-lg hover:bg-red-500/10 transition-colors"
              style={{ color: "#e64545" }}
              title="O'chirish"
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </div>
    </Card>
  );
};

// ─── Modal wrapper ────────────────────────────────────────────────────────
const Modal: React.FC<{
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ title, onClose, children }) => (
  <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
    <Card className="w-full max-w-md max-h-[90vh] overflow-y-auto">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold" style={{ color: "var(--text-primary)" }}>
          {title}
        </h3>
        <button onClick={onClose}>
          <X size={20} style={{ color: "var(--text-secondary)" }} />
        </button>
      </div>
      {children}
    </Card>
  </div>
);

export default TrainingPage;
