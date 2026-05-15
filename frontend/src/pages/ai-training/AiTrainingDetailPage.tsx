import React from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, FileText, Youtube, Video, Loader2, Sparkles, Tag, ListChecks, Target, BookOpen, RefreshCw, AlertCircle } from "lucide-react";
import toast from "react-hot-toast";
import { profileService } from "../../services/profile.service";

const FILE_ICON: Record<string, React.ReactNode> = {
  pdf: <FileText size={28} className="text-red-400" />,
  md: <FileText size={28} className="text-blue-400" />,
  txt: <FileText size={28} className="text-gray-400" />,
  pptx: <FileText size={28} className="text-orange-400" />,
  youtube: <Youtube size={28} className="text-red-500" />,
  video: <Video size={28} className="text-purple-400" />,
};

const TYPE_LABEL: Record<string, string> = {
  pdf: "PDF",
  md: "Markdown",
  txt: "Matn fayli",
  pptx: "Presentatsiya",
  youtube: "YouTube",
  video: "Video",
};

const formatDate = (s: string) => {
  const d = new Date(s);
  return d.toLocaleString("uz-UZ", { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

const formatSize = (b: number) =>
  b < 1024 ? `${b}B` : b < 1024 * 1024 ? `${(b / 1024).toFixed(0)}KB` : `${(b / 1024 / 1024).toFixed(1)}MB`;

const Section: React.FC<{ icon: React.ReactNode; title: string; children: React.ReactNode; accent?: string }> = ({ icon, title, children, accent = "#a855f7" }) => (
  <div className="rounded-xl border p-5" style={{ borderColor: "var(--color-border)", backgroundColor: "var(--color-card-bg)" }}>
    <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2 mb-3" style={{ color: accent }}>
      {icon}
      {title}
    </h3>
    {children}
  </div>
);

const AiTrainingDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: doc, isLoading } = useQuery({
    queryKey: ["ai-training-detail", id],
    queryFn: () => profileService.getDocumentDetail(id!),
    enabled: !!id,
    refetchInterval: (q) => {
      const data = q.state.data as any;
      return data && data.reportStatus !== "done" && data.reportStatus !== "error" ? 4000 : false;
    },
  });

  const regenMut = useMutation({
    mutationFn: () => profileService.regenerateDocumentReport(id!),
    onSuccess: () => {
      toast.success("Hisobot qayta yaratilmoqda...");
      qc.invalidateQueries({ queryKey: ["ai-training-detail", id] });
      qc.invalidateQueries({ queryKey: ["ai-training-documents"] });
    },
    onError: () => toast.error("Xatolik"),
  });

  if (isLoading || !doc) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 size={28} className="animate-spin text-accent" />
      </div>
    );
  }

  const isPending = doc.reportStatus !== "done" && doc.reportStatus !== "error";
  const hasError = doc.reportStatus === "error";

  return (
    <div className="space-y-5 w-full">
      <div>
        <button
          onClick={() => navigate("/ai-training")}
          className="flex items-center gap-1 text-sm text-secondary hover:opacity-80 mb-3"
        >
          <ArrowLeft size={14} />
          Bilim manbalari ro'yxatiga qaytish
        </button>

        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl flex-shrink-0" style={{ backgroundColor: "rgba(168,85,247,0.08)" }}>
            {FILE_ICON[doc.fileType] || <FileText size={28} />}
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold break-words" style={{ color: "var(--text-primary)" }}>
              {doc.filename}
            </h1>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-secondary">
              <span className="px-2 py-0.5 rounded-full" style={{ backgroundColor: "rgba(168,85,247,0.15)", color: "#a855f7" }}>
                {TYPE_LABEL[doc.fileType] || doc.fileType.toUpperCase()}
              </span>
              <span>{formatSize(doc.size)}</span>
              <span>·</span>
              <span>{formatDate(doc.createdAt)}</span>
              <span>·</span>
              <span>{(doc.contentLength / 1000).toFixed(1)}K belgilar</span>
            </div>
          </div>
          <button
            onClick={() => regenMut.mutate()}
            disabled={regenMut.isPending || isPending}
            className="flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium hover:opacity-80 disabled:opacity-50"
            style={{ borderColor: "var(--color-border)", color: "var(--text-primary)" }}
          >
            <RefreshCw size={13} className={regenMut.isPending ? "animate-spin" : ""} />
            Qayta tahlil
          </button>
        </div>
      </div>

      {isPending && (
        <div className="flex items-center gap-3 p-5 rounded-xl border" style={{ borderColor: "var(--color-border)", backgroundColor: "rgba(168,85,247,0.05)" }}>
          <Loader2 size={20} className="animate-spin text-purple-500" />
          <div>
            <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>AI hisobot yaratilmoqda</p>
            <p className="text-xs text-secondary">Bu odatda 10-30 soniya oladi. Sahifa avtomatik yangilanadi.</p>
          </div>
        </div>
      )}

      {hasError && (
        <div className="flex items-center gap-3 p-5 rounded-xl border" style={{ borderColor: "rgba(239,68,68,0.3)", backgroundColor: "rgba(239,68,68,0.05)" }}>
          <AlertCircle size={20} className="text-red-500" />
          <div>
            <p className="text-sm font-medium text-red-500">Hisobot yaratib bo'lmadi</p>
            <p className="text-xs text-secondary">"Qayta tahlil" tugmasini bosing.</p>
          </div>
        </div>
      )}

      {doc.summary && (
        <Section icon={<Sparkles size={14} />} title="Qisqa xulosa" accent="#a855f7">
          <p className="text-sm leading-relaxed" style={{ color: "var(--text-primary)" }}>
            {doc.summary}
          </p>
        </Section>
      )}

      {doc.topics && Array.isArray(doc.topics) && doc.topics.length > 0 && (
        <Section icon={<Tag size={14} />} title="Asosiy mavzular" accent="#06b6d4">
          <div className="flex flex-wrap gap-2">
            {doc.topics.map((t, i) => (
              <span key={i} className="px-3 py-1 rounded-full text-xs font-medium" style={{ backgroundColor: "rgba(6,182,212,0.12)", color: "#06b6d4" }}>
                {t}
              </span>
            ))}
          </div>
        </Section>
      )}

      {doc.keyPoints && Array.isArray(doc.keyPoints) && doc.keyPoints.length > 0 && (
        <Section icon={<ListChecks size={14} />} title="Asosiy fikrlar" accent="#22c55e">
          <ul className="space-y-2">
            {doc.keyPoints.map((p, i) => (
              <li key={i} className="flex items-start gap-2 text-sm leading-relaxed" style={{ color: "var(--text-primary)" }}>
                <span className="text-green-500 mt-0.5 font-bold flex-shrink-0">{i + 1}.</span>
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {doc.applications && Array.isArray(doc.applications) && doc.applications.length > 0 && (
        <Section icon={<Target size={14} />} title="Sotuvda qanday qo'llash" accent="#f59e0b">
          <ul className="space-y-3">
            {doc.applications.map((a, i) => (
              <li key={i} className="flex items-start gap-3 text-sm leading-relaxed p-3 rounded-lg" style={{ backgroundColor: "rgba(245,158,11,0.05)", color: "var(--text-primary)" }}>
                <Target size={14} className="text-amber-500 mt-1 flex-shrink-0" />
                <span>{a}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {doc.conclusion && (
        <Section icon={<BookOpen size={14} />} title="Yakuniy xulosa" accent="#3b5ef5">
          <p className="text-sm leading-relaxed whitespace-pre-line" style={{ color: "var(--text-primary)" }}>
            {doc.conclusion}
          </p>
        </Section>
      )}

      {(doc.fileType === "youtube" || doc.fileType === "video") && (() => {
        const m = (doc.content || "").match(/youtube\.com\/watch\?v=([\w-]+)|youtu\.be\/([\w-]+)/);
        const videoId = m ? (m[1] || m[2]) : null;
        if (!videoId) return null;
        return (
          <Section icon={<Video size={14} />} title="Video" accent="#ef4444">
            <div className="aspect-video rounded-lg overflow-hidden bg-black">
              <iframe
                width="100%"
                height="100%"
                src={`https://www.youtube.com/embed/${videoId}`}
                title="YouTube video"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </Section>
        );
      })()}

      <Section icon={<FileText size={14} />} title="Manba matni (to'liq)" accent="#6b7280">
        <pre className="text-xs whitespace-pre-wrap font-mono leading-relaxed max-h-[600px] overflow-y-auto p-3 rounded-lg" style={{ backgroundColor: "var(--ds-bg-overlay, rgba(255,255,255,0.04))", color: "var(--text-secondary)" }}>
          {doc.content}
        </pre>
        <p className="text-[11px] mt-2 text-secondary/60">{doc.contentLength.toLocaleString()} belgi</p>
      </Section>
    </div>
  );
};

export default AiTrainingDetailPage;
