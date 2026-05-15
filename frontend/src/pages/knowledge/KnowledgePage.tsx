/**
 * EDIT-037 — Knowledge Base / Darsliklar sahifasi.
 *
 * "Sotuvchi bankga borishidan oldin o'qib chiqadi". Mavzular: Moliyaviy
 * ma'lumot, sud kassi, kurs tafsiloti.
 *
 * - Sotuvchi: faqat published maqolalarni ko'radi (read-only)
 * - Admin/ROP: yarat / tahrir / publish / o'chirish — to'liq CRUD
 *
 * Audit xulosalaridan kelgan maqolalar (`category=audit_insight`) alohida
 * filtr orqali ko'rinadi.
 */

import React, { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  BookOpen,
  Plus,
  Trash2,
  X,
  Search,
  Pencil,
  Eye,
  EyeOff,
  Tag,
  Calendar,
  Wand2,
} from "lucide-react";
import Card from "../../components/ui/Card";
import Skeleton from "../../components/ui/Skeleton";
import { knowledgeService } from "../../services/knowledge.service";
import { useAuth } from "../../store/authStore";
import type {
  KnowledgeArticle,
  KnowledgeArticleListItem,
  KnowledgeCategory,
} from "../../types";

const CATEGORIES: Array<{ value: KnowledgeCategory; label: string; emoji: string }> = [
  { value: "moliya", label: "Moliyaviy ma'lumot", emoji: "💰" },
  { value: "sud_kassi", label: "Sud kassi", emoji: "⚖️" },
  { value: "kurs", label: "Kurs tafsiloti", emoji: "🎓" },
  { value: "umumiy", label: "Umumiy", emoji: "📘" },
  { value: "audit_insight", label: "Audit xulosalari", emoji: "🔍" },
];

function categoryMeta(cat: string) {
  return (
    CATEGORIES.find((c) => c.value === cat) || {
      value: cat,
      label: cat,
      emoji: "📄",
    }
  );
}

interface EditorForm {
  id: string | null;
  title: string;
  category: KnowledgeCategory | string;
  content: string;
  tagsCsv: string;
  isPublished: boolean;
}

const blankForm = (): EditorForm => ({
  id: null,
  title: "",
  category: "umumiy",
  content: "",
  tagsCsv: "",
  isPublished: true,
});

const KnowledgePage: React.FC = () => {
  const qc = useQueryClient();
  const { userRole, managerUser } = useAuth();
  const role = userRole === "company" ? "admin" : managerUser?.role || "sotuvchi";
  const isAdmin = role === "admin" || role === "rop";

  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorForm | null>(null);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditForm, setAuditForm] = useState({
    audioId: "",
    title: "",
    tagsCsv: "",
  });

  // Debounce search
  React.useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  const articlesQ = useQuery({
    queryKey: ["knowledge-articles", categoryFilter, debouncedSearch],
    queryFn: () =>
      knowledgeService.listArticles({
        category: categoryFilter === "all" ? undefined : categoryFilter,
        q: debouncedSearch || undefined,
        limit: 100,
      }),
  });

  const detailQ = useQuery({
    queryKey: ["knowledge-article", selectedId],
    queryFn: () => knowledgeService.getArticle(selectedId!),
    enabled: !!selectedId,
  });

  const createMut = useMutation({
    mutationFn: () => {
      if (!editor) throw new Error("editor null");
      return knowledgeService.createArticle({
        title: editor.title.trim(),
        category: editor.category,
        content: editor.content,
        tags: csvToTags(editor.tagsCsv),
        isPublished: editor.isPublished,
      });
    },
    onSuccess: (article) => {
      toast.success("Maqola yaratildi");
      setEditor(null);
      setSelectedId(article.id);
      qc.invalidateQueries({ queryKey: ["knowledge-articles"] });
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || "Xatolik"),
  });

  const updateMut = useMutation({
    mutationFn: () => {
      if (!editor || !editor.id) throw new Error("editor.id yo'q");
      return knowledgeService.updateArticle(editor.id, {
        title: editor.title.trim(),
        category: editor.category,
        content: editor.content,
        tags: csvToTags(editor.tagsCsv),
        isPublished: editor.isPublished,
      });
    },
    onSuccess: (article) => {
      toast.success("Saqlandi");
      setEditor(null);
      qc.invalidateQueries({ queryKey: ["knowledge-articles"] });
      qc.invalidateQueries({ queryKey: ["knowledge-article", article.id] });
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || "Xatolik"),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => knowledgeService.deleteArticle(id),
    onSuccess: () => {
      toast.success("O'chirildi");
      setSelectedId(null);
      qc.invalidateQueries({ queryKey: ["knowledge-articles"] });
    },
  });

  const fromAuditMut = useMutation({
    mutationFn: () =>
      knowledgeService.createArticleFromAudit({
        audioId: auditForm.audioId.trim(),
        title: auditForm.title.trim() || undefined,
        tags: csvToTags(auditForm.tagsCsv),
      }),
    onSuccess: (article) => {
      toast.success("Audit'dan maqola yaratildi");
      setShowAuditModal(false);
      setAuditForm({ audioId: "", title: "", tagsCsv: "" });
      setSelectedId(article.id);
      qc.invalidateQueries({ queryKey: ["knowledge-articles"] });
    },
    onError: (err: any) =>
      toast.error(err?.response?.data?.error || "Xatolik"),
  });

  const articles = articlesQ.data || [];

  const groupedByCategory = useMemo(() => {
    const map = new Map<string, KnowledgeArticleListItem[]>();
    for (const a of articles) {
      const arr = map.get(a.category) || [];
      arr.push(a);
      map.set(a.category, arr);
    }
    return map;
  }, [articles]);

  return (
    <div className="px-4 md:px-6 py-4 max-w-6xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
        <div>
          <h1
            className="text-2xl font-bold flex items-center gap-2"
            style={{ color: "var(--text-primary)" }}
          >
            <BookOpen size={24} /> Knowledge Base
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
            Darsliklar — sotuvchi mijoz bilan gaplashishdan oldin o'qib chiqadi.
          </p>
        </div>

        {isAdmin && (
          <div className="flex gap-2 flex-wrap">
            <button
              onClick={() => setShowAuditModal(true)}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium border"
              style={{
                borderColor: "var(--color-border)",
                color: "var(--text-primary)",
              }}
              title="Audit xulosasidan yangi maqola yaratish"
            >
              <Wand2 size={14} />
              Audit'dan yaratish
            </button>
            <button
              onClick={() => setEditor(blankForm())}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium"
              style={{ backgroundColor: "#3b5ef5", color: "#fff" }}
            >
              <Plus size={14} />
              Yangi maqola
            </button>
          </div>
        )}
      </div>

      {/* Cross-link */}
      <div className="flex gap-2 flex-wrap text-sm mb-4">
        <Link
          to="/knowledge/objections"
          className="px-3 py-1.5 rounded-lg border transition-colors"
          style={{ borderColor: "var(--color-border)", color: "var(--text-secondary)" }}
        >
          → E'tirozlar kutubxonasi
        </Link>
        <Link
          to="/knowledge/trackers"
          className="px-3 py-1.5 rounded-lg border transition-colors"
          style={{ borderColor: "var(--color-border)", color: "var(--text-secondary)" }}
        >
          → Smart Trackers
        </Link>
        <Link
          to="/training"
          className="px-3 py-1.5 rounded-lg border transition-colors"
          style={{ borderColor: "var(--color-border)", color: "var(--text-secondary)" }}
        >
          → Training mode
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Sidebar — categories + list */}
        <div className="md:col-span-1 space-y-3">
          <Card>
            <div className="relative">
              <Search
                size={14}
                className="absolute top-2.5 left-3"
                style={{ color: "var(--text-secondary)" }}
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Qidirish..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border text-sm"
                style={{
                  backgroundColor: "var(--color-bg)",
                  borderColor: "var(--color-border)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
          </Card>

          <Card>
            <div className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: "var(--text-secondary)" }}>
              Kategoriyalar
            </div>
            <div className="space-y-1">
              <button
                onClick={() => setCategoryFilter("all")}
                className="w-full text-left px-2.5 py-1.5 rounded-md text-sm transition-colors"
                style={{
                  background:
                    categoryFilter === "all" ? "var(--ds-bg-overlay)" : "transparent",
                  color: "var(--text-primary)",
                }}
              >
                📚 Barchasi ({articles.length})
              </button>
              {CATEGORIES.map((c) => {
                const list = groupedByCategory.get(c.value) || [];
                return (
                  <button
                    key={c.value}
                    onClick={() => setCategoryFilter(c.value)}
                    className="w-full text-left px-2.5 py-1.5 rounded-md text-sm transition-colors flex justify-between items-center"
                    style={{
                      background:
                        categoryFilter === c.value
                          ? "var(--ds-bg-overlay)"
                          : "transparent",
                      color: "var(--text-primary)",
                    }}
                  >
                    <span>
                      {c.emoji} {c.label}
                    </span>
                    <span
                      className="text-xs"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {list.length}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card>
            <div className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: "var(--text-secondary)" }}>
              Maqolalar
            </div>
            {articlesQ.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-12 rounded-lg" />
                <Skeleton className="h-12 rounded-lg" />
              </div>
            ) : articles.length === 0 ? (
              <p className="text-xs py-4 text-center" style={{ color: "var(--text-secondary)" }}>
                Maqolalar yo'q
              </p>
            ) : (
              <div className="space-y-1 max-h-[calc(100vh-300px)] overflow-y-auto">
                {articles.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => setSelectedId(a.id)}
                    className="w-full text-left px-2.5 py-2 rounded-md text-sm transition-colors"
                    style={{
                      background:
                        selectedId === a.id
                          ? "var(--ds-bg-overlay)"
                          : "transparent",
                      color: "var(--text-primary)",
                    }}
                  >
                    <div className="font-medium truncate flex items-center gap-1.5">
                      {!a.isPublished && (
                        <EyeOff
                          size={12}
                          style={{ color: "var(--text-secondary)" }}
                        />
                      )}
                      {a.title}
                    </div>
                    <div
                      className="text-xs mt-0.5"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {categoryMeta(a.category).emoji} ·{" "}
                      {new Date(a.createdAt).toLocaleDateString("uz-UZ")}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Detail */}
        <div className="md:col-span-2">
          {selectedId ? (
            detailQ.isLoading ? (
              <Skeleton className="h-96 rounded-xl" />
            ) : detailQ.data ? (
              <ArticleDetail
                article={detailQ.data}
                isAdmin={isAdmin}
                onEdit={() =>
                  setEditor({
                    id: detailQ.data!.id,
                    title: detailQ.data!.title,
                    category: detailQ.data!.category,
                    content: detailQ.data!.content,
                    tagsCsv: (detailQ.data!.tags || []).join(", "),
                    isPublished: detailQ.data!.isPublished,
                  })
                }
                onDelete={() => {
                  if (window.confirm(`"${detailQ.data!.title}" maqolasini o'chirmoqchimisiz?`)) {
                    deleteMut.mutate(detailQ.data!.id);
                  }
                }}
              />
            ) : (
              <Card>
                <div className="py-12 text-center">
                  <p className="text-secondary">Maqola yuklanmadi</p>
                </div>
              </Card>
            )
          ) : (
            <Card>
              <div className="py-16 text-center">
                <BookOpen
                  size={32}
                  className="mx-auto mb-2 opacity-40"
                  style={{ color: "var(--text-secondary)" }}
                />
                <p className="text-secondary">
                  Chap tomondan maqolani tanlang
                </p>
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Editor modal */}
      {editor && (
        <EditorModal
          editor={editor}
          setEditor={setEditor}
          onClose={() => setEditor(null)}
          onSave={() => (editor.id ? updateMut.mutate() : createMut.mutate())}
          pending={createMut.isPending || updateMut.isPending}
        />
      )}

      {/* From audit modal */}
      {showAuditModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <Card className="w-full max-w-md">
            <div className="flex items-center justify-between mb-4">
              <h3
                className="text-lg font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                Audit xulosasidan maqola yaratish
              </h3>
              <button onClick={() => setShowAuditModal(false)}>
                <X size={20} style={{ color: "var(--text-secondary)" }} />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label
                  className="text-xs font-semibold"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Audio ID
                </label>
                <input
                  type="text"
                  value={auditForm.audioId}
                  onChange={(e) =>
                    setAuditForm({ ...auditForm, audioId: e.target.value })
                  }
                  placeholder="audio cuid"
                  className="w-full mt-1 px-3 py-2 rounded-lg border text-sm font-mono"
                  style={{
                    backgroundColor: "var(--color-bg)",
                    borderColor: "var(--color-border)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
              <div>
                <label
                  className="text-xs font-semibold"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Sarlavha (ixtiyoriy)
                </label>
                <input
                  type="text"
                  value={auditForm.title}
                  onChange={(e) =>
                    setAuditForm({ ...auditForm, title: e.target.value })
                  }
                  placeholder="Auto-generated bo'lsa, bo'sh qoldiring"
                  className="w-full mt-1 px-3 py-2 rounded-lg border text-sm"
                  style={{
                    backgroundColor: "var(--color-bg)",
                    borderColor: "var(--color-border)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
              <div>
                <label
                  className="text-xs font-semibold"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Teglar (vergul bilan)
                </label>
                <input
                  type="text"
                  value={auditForm.tagsCsv}
                  onChange={(e) =>
                    setAuditForm({ ...auditForm, tagsCsv: e.target.value })
                  }
                  placeholder="audit, narx, chegirma"
                  className="w-full mt-1 px-3 py-2 rounded-lg border text-sm"
                  style={{
                    backgroundColor: "var(--color-bg)",
                    borderColor: "var(--color-border)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
              <button
                onClick={() => fromAuditMut.mutate()}
                disabled={!auditForm.audioId.trim() || fromAuditMut.isPending}
                className="w-full py-2 rounded-lg font-medium disabled:opacity-50"
                style={{ backgroundColor: "#3b5ef5", color: "#fff" }}
              >
                {fromAuditMut.isPending ? "Yaratilmoqda..." : "Yaratish"}
              </button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};

// ─── Article detail ──────────────────────────────────────────────────────
const ArticleDetail: React.FC<{
  article: KnowledgeArticle;
  isAdmin: boolean;
  onEdit: () => void;
  onDelete: () => void;
}> = ({ article, isAdmin, onEdit, onDelete }) => {
  const meta = categoryMeta(article.category);
  return (
    <Card>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex-1">
          <div className="flex items-center gap-2 flex-wrap text-xs mb-1">
            <span
              className="px-2 py-0.5 rounded-md font-medium"
              style={{
                background: "var(--ds-bg-overlay)",
                color: "var(--text-secondary)",
              }}
            >
              {meta.emoji} {meta.label}
            </span>
            {!article.isPublished && (
              <span
                className="px-2 py-0.5 rounded-md font-medium flex items-center gap-1"
                style={{
                  background: "rgba(148,163,184,0.2)",
                  color: "#94a3b8",
                }}
              >
                <EyeOff size={10} /> Yashirin
              </span>
            )}
            <span
              className="flex items-center gap-1"
              style={{ color: "var(--text-secondary)" }}
            >
              <Calendar size={10} />
              {new Date(article.createdAt).toLocaleDateString("uz-UZ")}
            </span>
            <span
              className="flex items-center gap-1"
              style={{ color: "var(--text-secondary)" }}
            >
              <Eye size={10} />
              {article.viewCount}
            </span>
          </div>
          <h2 className="text-xl font-bold" style={{ color: "var(--text-primary)" }}>
            {article.title}
          </h2>
          {article.author && (
            <p
              className="text-xs mt-1"
              style={{ color: "var(--text-secondary)" }}
            >
              Muallif: {article.author.name}
            </p>
          )}
          {article.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {article.tags.map((t) => (
                <span
                  key={t}
                  className="text-xs px-1.5 py-0.5 rounded-md"
                  style={{
                    background: "rgba(59,94,245,0.12)",
                    color: "#3b5ef5",
                  }}
                >
                  <Tag size={9} className="inline mr-0.5" />
                  {t}
                </span>
              ))}
            </div>
          )}
        </div>

        {isAdmin && (
          <div className="flex items-center gap-1.5">
            <button
              onClick={onEdit}
              className="p-2 rounded-lg hover:bg-blue-500/10 transition-colors"
              style={{ color: "#3b5ef5" }}
              title="Tahrirlash"
            >
              <Pencil size={16} />
            </button>
            <button
              onClick={onDelete}
              className="p-2 rounded-lg hover:bg-red-500/10 transition-colors"
              style={{ color: "#e64545" }}
              title="O'chirish"
            >
              <Trash2 size={16} />
            </button>
          </div>
        )}
      </div>

      <div
        className="text-sm leading-relaxed"
        style={{ color: "var(--text-primary)" }}
      >
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            h1: ({ children }) => (
              <h1
                className="text-xl font-bold mt-4 mb-2"
                style={{ color: "var(--text-primary)" }}
              >
                {children}
              </h1>
            ),
            h2: ({ children }) => (
              <h2
                className="text-lg font-bold mt-4 mb-2"
                style={{ color: "var(--text-primary)" }}
              >
                {children}
              </h2>
            ),
            h3: ({ children }) => (
              <h3
                className="text-base font-semibold mt-3 mb-1.5"
                style={{ color: "var(--text-primary)" }}
              >
                {children}
              </h3>
            ),
            p: ({ children }) => <p className="my-2 leading-relaxed">{children}</p>,
            ul: ({ children }) => (
              <ul className="list-disc list-outside ml-5 my-2 space-y-1">{children}</ul>
            ),
            ol: ({ children }) => (
              <ol className="list-decimal list-outside ml-5 my-2 space-y-1">{children}</ol>
            ),
            li: ({ children }) => <li className="leading-relaxed">{children}</li>,
            strong: ({ children }) => <strong className="font-bold">{children}</strong>,
            em: ({ children }) => <em className="italic">{children}</em>,
            a: ({ href, children }) => (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:opacity-80"
                style={{ color: "#3b5ef5" }}
              >
                {children}
              </a>
            ),
            code: ({ children }) => (
              <code
                className="px-1.5 py-0.5 rounded text-xs font-mono"
                style={{ backgroundColor: "var(--ds-bg-overlay)" }}
              >
                {children}
              </code>
            ),
            blockquote: ({ children }) => (
              <blockquote
                className="pl-4 my-2 italic"
                style={{
                  borderLeft: "3px solid var(--color-border)",
                  color: "var(--text-secondary)",
                }}
              >
                {children}
              </blockquote>
            ),
            hr: () => <hr className="my-3" style={{ borderColor: "var(--color-border)" }} />,
          }}
        >
          {article.content}
        </ReactMarkdown>
      </div>

      {article.sourceAudioId && (
        <div
          className="mt-4 pt-3 border-t text-xs"
          style={{ borderColor: "var(--color-border)", color: "var(--text-secondary)" }}
        >
          Manba audio:{" "}
          <Link
            to={`/audio/${article.sourceAudioId}`}
            className="underline"
            style={{ color: "#3b5ef5" }}
          >
            audio ko'rish
          </Link>
        </div>
      )}
    </Card>
  );
};

// ─── Editor modal ────────────────────────────────────────────────────────
const EditorModal: React.FC<{
  editor: EditorForm;
  setEditor: (v: EditorForm) => void;
  onClose: () => void;
  onSave: () => void;
  pending: boolean;
}> = ({ editor, setEditor, onClose, onSave, pending }) => {
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
      <Card className="w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold" style={{ color: "var(--text-primary)" }}>
            {editor.id ? "Maqolani tahrirlash" : "Yangi maqola"}
          </h3>
          <button onClick={onClose}>
            <X size={20} style={{ color: "var(--text-secondary)" }} />
          </button>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="md:col-span-2">
              <label className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                Sarlavha
              </label>
              <input
                type="text"
                value={editor.title}
                onChange={(e) => setEditor({ ...editor, title: e.target.value })}
                placeholder="Masalan: Kursning narxi va shart-sharoitlari"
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
                Kategoriya
              </label>
              <select
                value={editor.category}
                onChange={(e) => setEditor({ ...editor, category: e.target.value })}
                className="w-full mt-1 px-3 py-2 rounded-lg border text-sm"
                style={{
                  backgroundColor: "var(--color-bg)",
                  borderColor: "var(--color-border)",
                  color: "var(--text-primary)",
                }}
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.emoji} {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                Teglar (vergul bilan)
              </label>
              <input
                type="text"
                value={editor.tagsCsv}
                onChange={(e) => setEditor({ ...editor, tagsCsv: e.target.value })}
                placeholder="narx, chegirma, bo'lib to'lash"
                className="w-full mt-1 px-3 py-2 rounded-lg border text-sm"
                style={{
                  backgroundColor: "var(--color-bg)",
                  borderColor: "var(--color-border)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
              Matn (Markdown qo'llab-quvvatlanadi)
            </label>
            <textarea
              value={editor.content}
              onChange={(e) => setEditor({ ...editor, content: e.target.value })}
              placeholder={"## Mavzu\n\nMatn..."}
              rows={14}
              className="w-full mt-1 px-3 py-2 rounded-lg border text-sm font-mono"
              style={{
                backgroundColor: "var(--color-bg)",
                borderColor: "var(--color-border)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={editor.isPublished}
              onChange={(e) =>
                setEditor({ ...editor, isPublished: e.target.checked })
              }
            />
            <span style={{ color: "var(--text-primary)" }}>
              Nashr qilingan (sotuvchilarga ko'rinadi)
            </span>
          </label>

          <button
            onClick={onSave}
            disabled={!editor.title.trim() || !editor.content.trim() || pending}
            className="w-full py-2 rounded-lg font-medium disabled:opacity-50"
            style={{ backgroundColor: "#3b5ef5", color: "#fff" }}
          >
            {pending ? "Saqlanmoqda..." : editor.id ? "Saqlash" : "Yaratish"}
          </button>
        </div>
      </Card>
    </div>
  );
};

function csvToTags(csv: string): string[] {
  return csv
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .slice(0, 30);
}

export default KnowledgePage;
