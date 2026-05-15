import React, { useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Brain, Upload, Youtube, Video, Trash2, Loader2, FileText, Link as LinkIcon, Sparkles, AlertCircle, CheckCircle2, ChevronRight } from "lucide-react";
import toast from "react-hot-toast";
import { profileService } from "../../services/profile.service";

type Tab = "files" | "youtube" | "video";

const TAB_BUTTONS: Array<{ key: Tab; label: string; icon: React.ReactNode }> = [
  { key: "files", label: "Hujjatlar (PDF/MD/TXT/PPTX)", icon: <FileText size={14} /> },
  { key: "youtube", label: "YouTube linklar", icon: <Youtube size={14} /> },
  { key: "video", label: "Video upload", icon: <Video size={14} /> },
];

const FILE_ICON: Record<string, React.ReactNode> = {
  pdf: <FileText size={20} className="text-red-400" />,
  md: <FileText size={20} className="text-blue-400" />,
  txt: <FileText size={20} className="text-gray-400" />,
  pptx: <FileText size={20} className="text-orange-400" />,
  youtube: <Youtube size={20} className="text-red-500" />,
  video: <Video size={20} className="text-purple-400" />,
};

const TYPE_LABEL: Record<string, string> = {
  pdf: "PDF",
  md: "Markdown",
  txt: "Matn",
  pptx: "Presentatsiya",
  youtube: "YouTube",
  video: "Video",
};

const formatSize = (b: number) =>
  b < 1024 ? `${b}B` : b < 1024 * 1024 ? `${(b / 1024).toFixed(0)}KB` : `${(b / 1024 / 1024).toFixed(1)}MB`;

const formatDate = (s: string) => {
  const d = new Date(s);
  return d.toLocaleDateString("uz-UZ", { day: "2-digit", month: "short", year: "numeric" });
};

const FileUploader: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const handle = async (file: File) => {
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!["pdf", "md", "txt", "pptx"].includes(ext)) {
      toast.error("Faqat PDF, MD, TXT, PPTX qabul qilinadi");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast.error("Fayl 20MB dan oshmasin");
      return;
    }
    setBusy(true);
    try {
      await profileService.uploadDocument(file);
      toast.success(`${file.name} yuklandi — AI hisobot tayyorlanmoqda`);
      onDone();
    } catch {
      toast.error("Yuklashda xatolik");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div
      onClick={() => ref.current?.click()}
      className="border-2 border-dashed rounded-xl p-6 text-center cursor-pointer"
      style={{ borderColor: "var(--color-border)" }}
    >
      <input ref={ref} type="file" accept=".pdf,.md,.txt,.pptx" className="hidden" onChange={(e) => {
        const f = e.target.files?.[0];
        if (f) handle(f);
        if (ref.current) ref.current.value = "";
      }} />
      {busy ? <Loader2 size={24} className="animate-spin mx-auto text-accent" /> : (
        <>
          <Upload size={24} className="mx-auto mb-2 text-secondary" />
          <p className="text-sm text-secondary">Bosing va fayl tanlang</p>
          <p className="text-xs text-secondary/60 mt-1">PDF · MD · TXT · PPTX (max 20MB)</p>
        </>
      )}
    </div>
  );
};

const YoutubeUploader: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!url.trim()) {
      toast.error("YouTube URL kiriting");
      return;
    }
    setBusy(true);
    try {
      await profileService.uploadYoutube(url.trim(), title.trim() || undefined);
      toast.success("YouTube transkript yuklandi — AI hisobot tayyorlanmoqda");
      setUrl("");
      setTitle("");
      onDone();
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "YouTube transkripti olib bo'lmadi");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3 p-5 rounded-xl border" style={{ borderColor: "var(--color-border)" }}>
      <div>
        <label className="text-xs text-secondary mb-1 block">YouTube link</label>
        <div className="flex items-center gap-2">
          <LinkIcon size={14} className="text-secondary" />
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=..."
            className="flex-1 h-9 px-3 rounded-lg border bg-transparent text-sm focus:outline-none"
            style={{ borderColor: "var(--color-border)", color: "var(--text-primary)" }}
          />
        </div>
      </div>
      <div>
        <label className="text-xs text-secondary mb-1 block">Sarlavha (ixtiyoriy)</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Mavzu nomi"
          className="w-full h-9 px-3 rounded-lg border bg-transparent text-sm focus:outline-none"
          style={{ borderColor: "var(--color-border)", color: "var(--text-primary)" }}
        />
      </div>
      <button
        onClick={submit}
        disabled={busy || !url.trim()}
        className="w-full h-9 rounded-lg text-sm font-medium disabled:opacity-50"
        style={{ backgroundColor: "var(--color-accent)", color: "#fff" }}
      >
        {busy ? <Loader2 size={14} className="animate-spin mx-auto" /> : "Transkript olish va yuklash"}
      </button>
      <p className="text-[11px] text-secondary/60">
        Faqat YouTube videolarda subtitr (auto yoki qo'lda) bo'lishi shart.
      </p>
    </div>
  );
};

const VideoUploader: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const handle = async (file: File) => {
    if (file.size > 500 * 1024 * 1024) {
      toast.error("Video 500MB dan oshmasin");
      return;
    }
    setBusy(true);
    setProgress(0);
    try {
      await profileService.uploadVideo(file, setProgress);
      toast.success(`${file.name} transkripsiya qilindi — AI hisobot tayyorlanmoqda`);
      onDone();
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Video transkripsiyasida xatolik");
    } finally {
      setBusy(false);
      setProgress(0);
    }
  };
  return (
    <div
      onClick={() => !busy && ref.current?.click()}
      className="border-2 border-dashed rounded-xl p-6 text-center cursor-pointer"
      style={{ borderColor: "var(--color-border)" }}
    >
      <input ref={ref} type="file" accept="video/*" className="hidden" onChange={(e) => {
        const f = e.target.files?.[0];
        if (f) handle(f);
        if (ref.current) ref.current.value = "";
      }} />
      {busy ? (
        <div>
          <Loader2 size={24} className="animate-spin mx-auto text-accent mb-2" />
          <p className="text-sm text-secondary">
            {progress < 100 ? `Yuklanmoqda... ${progress}%` : "Transkripsiya bajarilmoqda (1-3 daqiqa)"}
          </p>
        </div>
      ) : (
        <>
          <Video size={24} className="mx-auto mb-2 text-secondary" />
          <p className="text-sm text-secondary">Video tanlash</p>
          <p className="text-xs text-secondary/60 mt-1">MP4, MOV, MKV va boshqalar (max 500MB)</p>
        </>
      )}
    </div>
  );
};

const StatusBadge: React.FC<{ status?: string }> = ({ status }) => {
  if (status === "done") {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full" style={{ backgroundColor: "rgba(34,197,94,0.15)", color: "#22c55e" }}>
        <CheckCircle2 size={10} /> AI tahlil qildi
      </span>
    );
  }
  if (status === "error") {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full" style={{ backgroundColor: "rgba(239,68,68,0.15)", color: "#ef4444" }}>
        <AlertCircle size={10} /> Xato
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full" style={{ backgroundColor: "rgba(168,85,247,0.15)", color: "#a855f7" }}>
      <Loader2 size={10} className="animate-spin" /> AI tahlil qilmoqda
    </span>
  );
};

const AiTrainingPage: React.FC = () => {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("files");

  const { data: docs = [] } = useQuery({
    queryKey: ["ai-training-documents"],
    queryFn: () => profileService.listDocuments(),
    refetchInterval: (q) => {
      // Auto-refresh agar pending hisoboti bor bo'lsa
      const data = q.state.data as Array<{ reportStatus?: string }> | undefined;
      const pending = (data || []).some((d) => d.reportStatus !== "done" && d.reportStatus !== "error");
      return pending ? 5000 : false;
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => profileService.deleteDocument(id),
    onSuccess: () => {
      toast.success("O'chirildi");
      qc.invalidateQueries({ queryKey: ["ai-training-documents"] });
    },
    onError: () => toast.error("O'chirishda xatolik"),
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["ai-training-documents"] });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
          <Brain size={24} className="text-purple-500" />
          AI o'qitish
        </h1>
        <p className="text-sm text-secondary mt-1">
          Bu yerda yuklangan hujjatlar, YouTube videolar va video fayllardan AI Maslahatchi RAG yaratadi.
          Yuklanganidan keyin AI har bir manbani tahlil qilib, qisqacha xulosa va amaliy qo'llash hisobotini chiqaradi.
        </p>
      </div>

      <div className="flex gap-1 p-1 rounded-xl border w-full sm:w-fit overflow-x-auto" style={{ borderColor: "var(--color-border)", backgroundColor: "var(--color-card-bg)" }}>
        {TAB_BUTTONS.map((b) => (
          <button
            key={b.key}
            onClick={() => setTab(b.key)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap"
            style={{
              backgroundColor: tab === b.key ? "var(--color-accent)" : "transparent",
              color: tab === b.key ? "#fff" : "var(--text-secondary)",
            }}
          >
            {b.icon}
            {b.label}
          </button>
        ))}
      </div>

      <div>
        {tab === "files" && <FileUploader onDone={refresh} />}
        {tab === "youtube" && <YoutubeUploader onDone={refresh} />}
        {tab === "video" && <VideoUploader onDone={refresh} />}
      </div>

      <div>
        <h2 className="text-base font-semibold mb-3" style={{ color: "var(--text-primary)" }}>
          Bilim manbalari ({docs.length})
        </h2>
        {docs.length === 0 ? (
          <p className="text-sm text-secondary p-4 rounded-lg border text-center" style={{ borderColor: "var(--color-border)" }}>
            Hozircha bilim manbalari yo'q. Yuqoridan yuklang.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {docs.map((doc) => (
              <div
                key={doc.id}
                onClick={() => navigate(`/ai-training/${doc.id}`)}
                className="group cursor-pointer rounded-xl border p-4 transition-all hover:-translate-y-0.5"
                style={{
                  borderColor: "var(--color-border)",
                  backgroundColor: "var(--color-card-bg)",
                }}
              >
                <div className="flex items-start gap-3 mb-3">
                  <div className="p-2 rounded-lg flex-shrink-0" style={{ backgroundColor: "rgba(168,85,247,0.08)" }}>
                    {FILE_ICON[doc.fileType] || <FileText size={20} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-semibold truncate" style={{ color: "var(--text-primary)" }}>
                      {doc.filename}
                    </h3>
                    <div className="flex items-center gap-2 mt-1 text-[11px] text-secondary">
                      <span>{TYPE_LABEL[doc.fileType] || doc.fileType.toUpperCase()}</span>
                      <span>·</span>
                      <span>{formatSize(doc.size)}</span>
                      <span>·</span>
                      <span>{formatDate(doc.createdAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="mb-3">
                  <StatusBadge status={doc.reportStatus} />
                </div>

                {doc.summary ? (
                  <p className="text-xs leading-relaxed line-clamp-3" style={{ color: "var(--text-secondary)" }}>
                    {doc.summary}
                  </p>
                ) : doc.reportStatus === "error" ? (
                  <p className="text-xs italic" style={{ color: "var(--text-secondary)" }}>
                    AI hisobotni yarata olmadi
                  </p>
                ) : (
                  <p className="text-xs italic flex items-center gap-1" style={{ color: "var(--text-secondary)" }}>
                    <Sparkles size={10} /> AI hisobot tayyorlanmoqda...
                  </p>
                )}

                <div className="flex items-center justify-between mt-4 pt-3 border-t" style={{ borderColor: "var(--color-border)" }}>
                  <span className="text-xs flex items-center gap-1 group-hover:translate-x-0.5 transition-transform" style={{ color: "var(--color-accent)" }}>
                    To'liq hisobotni ko'rish
                    <ChevronRight size={12} />
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(`"${doc.filename}"ni o'chirasizmi?`)) deleteMut.mutate(doc.id);
                    }}
                    className="p-1 rounded hover:bg-red-500/10"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default AiTrainingPage;
