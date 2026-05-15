// EDIT-021 — Audit Templates admin page.
//
// Admin yangi audit checklist'larini yaratishi, tahrirlashi va kompaniyaning
// hozirgi audit setup'iga "apply" qilishi mumkin. Apply — mavjud
// CriteriaCategory + Criteria'larni qayta yaratadi (eski'lari o'chiriladi).

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  Plus,
  Pencil,
  Trash2,
  ChevronDown,
  ChevronRight,
  Star,
  PlayCircle,
} from "lucide-react";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import Badge from "../../components/ui/Badge";
import {
  auditTemplateService,
  type AuditTemplate,
  type AuditTemplateCategory,
  type AuditTemplateChildCriteria,
} from "../../services/audit-template.service";

// ─── Bo'sh form state ──────────────────────────────────────────────────────

interface EditorState {
  id?: string;
  name: string;
  description: string;
  isDefault: boolean;
  categories: AuditTemplateCategory[];
}

const EMPTY_EDITOR: EditorState = {
  name: "",
  description: "",
  isDefault: false,
  categories: [],
};

const newCategory = (sortOrder: number): AuditTemplateCategory => ({
  name: "",
  description: "",
  weight: null,
  sortOrder,
  criteria: [],
});

const newChild = (sortOrder: number): AuditTemplateChildCriteria => ({
  name: "",
  description: "",
  weight: 20,
  sortOrder,
});

// ─── Sahifa ────────────────────────────────────────────────────────────────

const AuditTemplatesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editor, setEditor] = useState<EditorState>(EMPTY_EDITOR);
  const [expandedCatIdx, setExpandedCatIdx] = useState<Set<number>>(new Set());
  const [confirmApplyId, setConfirmApplyId] = useState<string | null>(null);

  const { data: templates, isLoading } = useQuery({
    queryKey: ["audit-templates"],
    queryFn: () => auditTemplateService.list(),
  });

  const createMut = useMutation({
    mutationFn: (payload: EditorState) =>
      auditTemplateService.create({
        name: payload.name,
        description: payload.description || undefined,
        isDefault: payload.isDefault,
        criteria: payload.categories,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["audit-templates"] });
      toast.success("Template yaratildi");
      setEditorOpen(false);
      setEditor(EMPTY_EDITOR);
    },
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { error?: string } } })?.response
        ?.data?.error;
      toast.error(msg || "Template yaratishda xatolik");
    },
  });

  const updateMut = useMutation({
    mutationFn: (payload: EditorState) =>
      auditTemplateService.update(payload.id!, {
        name: payload.name,
        description: payload.description || undefined,
        isDefault: payload.isDefault,
        criteria: payload.categories,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["audit-templates"] });
      toast.success("Template yangilandi");
      setEditorOpen(false);
      setEditor(EMPTY_EDITOR);
    },
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { error?: string } } })?.response
        ?.data?.error;
      toast.error(msg || "Template'ni yangilashda xatolik");
    },
  });

  const removeMut = useMutation({
    mutationFn: (id: string) => auditTemplateService.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["audit-templates"] });
      toast.success("Template arxivlandi");
    },
    onError: () => toast.error("O'chirishda xatolik"),
  });

  const applyMut = useMutation({
    mutationFn: (id: string) => auditTemplateService.apply(id),
    onSuccess: (data) => {
      toast.success(
        `Qo'llandi: ${data.createdCategories} etap, ${data.createdCriteria} mezon`
      );
      queryClient.invalidateQueries({ queryKey: ["criteria"] });
      setConfirmApplyId(null);
    },
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { error?: string } } })?.response
        ?.data?.error;
      toast.error(msg || "Apply qilishda xatolik");
      setConfirmApplyId(null);
    },
  });

  // ─── Editor helpers ──────────────────────────────────────────────────

  const openCreate = () => {
    setEditor(EMPTY_EDITOR);
    setExpandedCatIdx(new Set());
    setEditorOpen(true);
  };

  const openEdit = (tpl: AuditTemplate) => {
    setEditor({
      id: tpl.id,
      name: tpl.name,
      description: tpl.description || "",
      isDefault: tpl.isDefault,
      categories: (tpl.criteria || []).map((c, idx) => ({
        name: c.name || "",
        description: c.description || "",
        weight: c.weight ?? null,
        sortOrder: c.sortOrder ?? idx + 1,
        criteria: (c.criteria || []).map((ch, jdx) => ({
          name: ch.name || "",
          description: ch.description || "",
          weight: ch.weight ?? 20,
          sortOrder: ch.sortOrder ?? jdx + 1,
        })),
      })),
    });
    setExpandedCatIdx(new Set());
    setEditorOpen(true);
  };

  const submit = () => {
    if (!editor.name.trim()) {
      toast.error("Template nomi kiritilishi shart");
      return;
    }
    if (editor.categories.length === 0) {
      toast.error("Kamida 1 ta etap qo'shing");
      return;
    }
    if (editor.categories.some((c) => !c.name.trim())) {
      toast.error("Har etap nomi bo'lishi shart");
      return;
    }
    if (editor.id) updateMut.mutate(editor);
    else createMut.mutate(editor);
  };

  const addCategory = () => {
    setEditor((s) => ({
      ...s,
      categories: [...s.categories, newCategory(s.categories.length + 1)],
    }));
    setExpandedCatIdx((s) => {
      const next = new Set(s);
      next.add(editor.categories.length);
      return next;
    });
  };

  const updateCategory = (idx: number, patch: Partial<AuditTemplateCategory>) => {
    setEditor((s) => ({
      ...s,
      categories: s.categories.map((c, i) => (i === idx ? { ...c, ...patch } : c)),
    }));
  };

  const removeCategory = (idx: number) => {
    setEditor((s) => ({
      ...s,
      categories: s.categories
        .filter((_, i) => i !== idx)
        .map((c, i) => ({ ...c, sortOrder: i + 1 })),
    }));
  };

  const moveCategory = (idx: number, dir: -1 | 1) => {
    setEditor((s) => {
      const arr = [...s.categories];
      const target = idx + dir;
      if (target < 0 || target >= arr.length) return s;
      [arr[idx], arr[target]] = [arr[target], arr[idx]];
      return { ...s, categories: arr.map((c, i) => ({ ...c, sortOrder: i + 1 })) };
    });
  };

  const toggleExpand = (idx: number) => {
    setExpandedCatIdx((s) => {
      const next = new Set(s);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const addChild = (catIdx: number) => {
    setEditor((s) => ({
      ...s,
      categories: s.categories.map((c, i) =>
        i === catIdx
          ? {
              ...c,
              criteria: [
                ...(c.criteria || []),
                newChild((c.criteria || []).length + 1),
              ],
            }
          : c
      ),
    }));
    setExpandedCatIdx((s) => {
      const next = new Set(s);
      next.add(catIdx);
      return next;
    });
  };

  const updateChild = (
    catIdx: number,
    chIdx: number,
    patch: Partial<AuditTemplateChildCriteria>
  ) => {
    setEditor((s) => ({
      ...s,
      categories: s.categories.map((c, i) =>
        i === catIdx
          ? {
              ...c,
              criteria: (c.criteria || []).map((ch, j) =>
                j === chIdx ? { ...ch, ...patch } : ch
              ),
            }
          : c
      ),
    }));
  };

  const removeChild = (catIdx: number, chIdx: number) => {
    setEditor((s) => ({
      ...s,
      categories: s.categories.map((c, i) =>
        i === catIdx
          ? {
              ...c,
              criteria: (c.criteria || [])
                .filter((_, j) => j !== chIdx)
                .map((ch, j) => ({ ...ch, sortOrder: j + 1 })),
            }
          : c
      ),
    }));
  };

  const sortedTemplates = useMemo(
    () =>
      (templates || []).slice().sort((a, b) => {
        if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
        return (
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      }),
    [templates]
  );

  // ─── Render ──────────────────────────────────────────────────────────

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-white">
            Audit Template'lar
          </h1>
          <p className="text-sm text-secondary mt-1 max-w-2xl">
            Audit checklist'ini kompaniyangiz uchun sozlang. "Qo'llash" tugmasi
            tanlangan template'ni kompaniyaning faol audit setup'iga ko'chiradi
            (mavjud kategoriya + mezonlar qayta yaratiladi).
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus size={16} />
          Yangi template
        </Button>
      </div>

      {isLoading ? (
        <div className="text-sm text-secondary">Yuklanmoqda…</div>
      ) : sortedTemplates.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-8 text-center">
          <p className="text-secondary text-sm">
            Hozircha template yo'q. Birinchisini qo'shing.
          </p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-secondary">
                  <th className="text-left px-4 py-3 font-medium">Nomi</th>
                  <th className="text-left px-4 py-3 font-medium">Tavsif</th>
                  <th className="text-center px-4 py-3 font-medium">Etaplar</th>
                  <th className="text-center px-4 py-3 font-medium">Default</th>
                  <th className="text-right px-4 py-3 font-medium">Amallar</th>
                </tr>
              </thead>
              <tbody>
                {sortedTemplates.map((t) => {
                  const cats = Array.isArray(t.criteria) ? t.criteria : [];
                  const totalChildren = cats.reduce(
                    (acc, c) =>
                      acc + (Array.isArray(c.criteria) ? c.criteria.length : 0),
                    0
                  );
                  return (
                    <tr
                      key={t.id}
                      className="border-b border-border last:border-b-0 hover:bg-primary/30"
                    >
                      <td className="px-4 py-3">
                        <div className="text-white font-medium">{t.name}</div>
                      </td>
                      <td className="px-4 py-3 text-secondary max-w-md truncate">
                        {t.description || "—"}
                      </td>
                      <td className="px-4 py-3 text-center text-white">
                        {cats.length}{" "}
                        <span className="text-secondary text-xs">
                          / {totalChildren} mezon
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        {t.isDefault ? (
                          <Badge variant="success">
                            <span className="inline-flex items-center gap-1">
                              <Star size={11} />
                              Default
                            </span>
                          </Badge>
                        ) : (
                          <span className="text-secondary text-xs">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => setConfirmApplyId(t.id)}
                            className="p-2 rounded-lg text-accent hover:bg-accent/10 transition-colors"
                            title="Kompaniyaga qo'llash"
                          >
                            <PlayCircle size={16} />
                          </button>
                          <button
                            onClick={() => openEdit(t)}
                            className="p-2 rounded-lg text-accent hover:bg-accent/10 transition-colors"
                            title="Tahrirlash"
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            onClick={() => {
                              if (
                                confirm(
                                  `"${t.name}" template'ni arxivlamoqchimisiz?`
                                )
                              ) {
                                removeMut.mutate(t.id);
                              }
                            }}
                            className="p-2 rounded-lg text-danger hover:bg-danger/10 transition-colors"
                            title="Arxivlash"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── Editor Modal ──────────────────────────────────────────── */}
      <Modal
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editor.id ? "Template tahrirlash" : "Yangi template"}
        size="lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="space-y-5"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-secondary mb-1">
                Nomi *
              </label>
              <input
                type="text"
                value={editor.name}
                onChange={(e) =>
                  setEditor((s) => ({ ...s, name: e.target.value }))
                }
                className="w-full px-4 py-2.5 bg-primary border border-border rounded-xl text-white"
                placeholder="Masalan: Standart audit"
                required
              />
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={editor.isDefault}
                  onChange={(e) =>
                    setEditor((s) => ({ ...s, isDefault: e.target.checked }))
                  }
                  className="w-4 h-4 accent-accent"
                />
                <span className="text-sm text-white">
                  Default template (kompaniya uchun standart)
                </span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-sm text-secondary mb-1">Tavsif</label>
            <textarea
              value={editor.description}
              onChange={(e) =>
                setEditor((s) => ({ ...s, description: e.target.value }))
              }
              rows={2}
              className="w-full px-4 py-2.5 bg-primary border border-border rounded-xl text-white resize-none"
              placeholder="Bu template qachon ishlatiladi? Qisqa eslatma."
            />
          </div>

          {/* ─── Etaplar jadvali ─────────────────────────────── */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-white">Etaplar</h4>
              <Button size="sm" variant="secondary" onClick={addCategory}>
                <Plus size={14} />
                Etap qo'shish
              </Button>
            </div>

            {editor.categories.length === 0 ? (
              <p className="text-sm text-secondary py-4 text-center border border-dashed border-border rounded-xl">
                Hali etap qo'shilmagan
              </p>
            ) : (
              <div className="space-y-2">
                {editor.categories.map((cat, idx) => {
                  const isOpen = expandedCatIdx.has(idx);
                  const childCount = Array.isArray(cat.criteria)
                    ? cat.criteria.length
                    : 0;
                  return (
                    <div
                      key={idx}
                      className="border border-border rounded-xl bg-primary/30"
                    >
                      <div className="flex items-center gap-2 p-3">
                        <button
                          type="button"
                          onClick={() => toggleExpand(idx)}
                          className="p-1 text-secondary hover:text-white"
                          title={isOpen ? "Yopish" : "Ochish"}
                        >
                          {isOpen ? (
                            <ChevronDown size={16} />
                          ) : (
                            <ChevronRight size={16} />
                          )}
                        </button>
                        <span className="text-secondary text-xs w-6 shrink-0">
                          {idx + 1}.
                        </span>
                        <input
                          type="text"
                          value={cat.name}
                          onChange={(e) =>
                            updateCategory(idx, { name: e.target.value })
                          }
                          placeholder="Etap nomi"
                          className="flex-1 px-3 py-1.5 bg-primary border border-border rounded-lg text-white text-sm"
                        />
                        <input
                          type="number"
                          value={cat.weight ?? ""}
                          onChange={(e) =>
                            updateCategory(idx, {
                              weight:
                                e.target.value === ""
                                  ? null
                                  : Number(e.target.value),
                            })
                          }
                          min={0}
                          max={100}
                          placeholder="Vazn %"
                          className="w-20 px-2 py-1.5 bg-primary border border-border rounded-lg text-white text-sm text-center"
                          title="Etap vazni (0-100%)"
                        />
                        <span className="text-secondary text-xs shrink-0 w-14 text-center">
                          {childCount} mezon
                        </span>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveCategory(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 text-secondary hover:text-white disabled:opacity-30"
                            title="Yuqoriga"
                          >
                            ▲
                          </button>
                          <button
                            type="button"
                            onClick={() => moveCategory(idx, 1)}
                            disabled={idx === editor.categories.length - 1}
                            className="p-1 text-secondary hover:text-white disabled:opacity-30"
                            title="Pastga"
                          >
                            ▼
                          </button>
                          <button
                            type="button"
                            onClick={() => removeCategory(idx)}
                            className="p-1 text-danger hover:bg-danger/10 rounded"
                            title="Etapni o'chirish"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="px-3 pb-3 space-y-2">
                          <textarea
                            value={cat.description || ""}
                            onChange={(e) =>
                              updateCategory(idx, {
                                description: e.target.value,
                              })
                            }
                            placeholder="Etap tavsifi (ixtiyoriy)"
                            rows={2}
                            className="w-full px-3 py-1.5 bg-primary border border-border rounded-lg text-white text-sm resize-none"
                          />

                          <div className="border-t border-border pt-2 space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-xs text-secondary uppercase tracking-wide">
                                Etap ichidagi mezonlar
                              </span>
                              <button
                                type="button"
                                onClick={() => addChild(idx)}
                                className="text-xs text-accent hover:underline"
                              >
                                + Mezon qo'shish
                              </button>
                            </div>
                            {(cat.criteria || []).length === 0 ? (
                              <p className="text-xs text-secondary py-2">
                                Mezon yo'q
                              </p>
                            ) : (
                              <div className="space-y-1.5">
                                {(cat.criteria || []).map((ch, chIdx) => (
                                  <div
                                    key={chIdx}
                                    className="flex items-center gap-2"
                                  >
                                    <span className="text-secondary text-xs w-6 shrink-0">
                                      {chIdx + 1}.
                                    </span>
                                    <input
                                      type="text"
                                      value={ch.name}
                                      onChange={(e) =>
                                        updateChild(idx, chIdx, {
                                          name: e.target.value,
                                        })
                                      }
                                      placeholder="Mezon nomi"
                                      className="flex-1 px-2 py-1 bg-primary border border-border rounded text-white text-sm"
                                    />
                                    <input
                                      type="number"
                                      value={ch.weight ?? ""}
                                      onChange={(e) =>
                                        updateChild(idx, chIdx, {
                                          weight:
                                            e.target.value === ""
                                              ? undefined
                                              : Number(e.target.value),
                                        })
                                      }
                                      min={0}
                                      max={100}
                                      placeholder="%"
                                      title="Mezon vazni"
                                      className="w-16 px-2 py-1 bg-primary border border-border rounded text-white text-sm text-center"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => removeChild(idx, chIdx)}
                                      className="p-1 text-danger hover:bg-danger/10 rounded"
                                      title="Mezonni o'chirish"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-border">
            <Button
              variant="secondary"
              onClick={() => setEditorOpen(false)}
            >
              Bekor qilish
            </Button>
            <Button
              type="submit"
              loading={createMut.isPending || updateMut.isPending}
            >
              {editor.id ? "Saqlash" : "Yaratish"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ─── Apply Confirmation Modal ──────────────────────────────── */}
      <Modal
        isOpen={!!confirmApplyId}
        onClose={() => setConfirmApplyId(null)}
        title="Template'ni kompaniyaga qo'llash"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-white leading-relaxed">
            Bu template'ni qo'llasangiz, kompaniyaning hozirgi{" "}
            <strong>barcha mavjud audit kategoriyalari va mezonlari</strong>{" "}
            o'chiriladi va shu template asosida yangidan yaratiladi.
          </p>
          <p className="text-sm text-secondary">
            Ushbu amal qaytarib bo'lmaydi. Davom etasizmi?
          </p>
          <div className="flex justify-end gap-3">
            <Button
              variant="secondary"
              onClick={() => setConfirmApplyId(null)}
            >
              Bekor qilish
            </Button>
            <Button
              variant="danger"
              loading={applyMut.isPending}
              onClick={() => confirmApplyId && applyMut.mutate(confirmApplyId)}
            >
              Ha, qo'llash
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default AuditTemplatesPage;
