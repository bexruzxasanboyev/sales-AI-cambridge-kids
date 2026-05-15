// EDIT-038 — Course Tariffs admin page.
//
// Admin yangi konsultant tariflarini yaratadi, tahrirlaydi va sotuvchilarga
// tavsiya beradi. Misol Vision School:
//   - "Konsultant 2 oy" — 2,200,000 so'm, 2 oy, "bugun ro'yxatdan o'tsangiz"
//     100% chegirma → 0 so'm
//   - "VIP 6 oy" — 6,500,000 so'm, 6 oy, 3-oydan boshlab daromad
//
// SMS Status: tarifda `smsEnabled` field bor — Telegram/SMS bildirishnomalari
// orqali mijozga muddat tugashi haqida xabar yuboriladi (keyingi Sprint'da
// scheduler bilan ulanadi).

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  Plus,
  Pencil,
  Trash2,
  Calculator,
  Bell,
  BellOff,
  Calendar,
} from "lucide-react";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import Badge from "../../components/ui/Badge";
import {
  tariffService,
  type CourseTariff,
  type TariffDiscount,
  type TariffCalculateResult,
} from "../../services/tariff.service";

// ─── Bo'sh form state ──────────────────────────────────────────────────────

interface EditorState {
  id?: string;
  name: string;
  description: string;
  basePrice: string; // input — string sifatida saqlanadi
  monthCount: number;
  startMonth: number;
  smsEnabled: boolean;
  isActive: boolean;
  discounts: TariffDiscount[];
}

const EMPTY_EDITOR: EditorState = {
  name: "",
  description: "",
  basePrice: "0",
  monthCount: 1,
  startMonth: 1,
  smsEnabled: true,
  isActive: true,
  discounts: [],
};

// UZS formatlash (raqamlar orasiga bo'sh joy)
const formatUZS = (raw: string | number | bigint): string => {
  const s = String(raw).replace(/\D+/g, "");
  if (!s) return "0";
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
};

// ─── Sahifa ────────────────────────────────────────────────────────────────

const TariffsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editor, setEditor] = useState<EditorState>(EMPTY_EDITOR);
  const [calculatorOpen, setCalculatorOpen] = useState<string | null>(null);
  const [calcResult, setCalcResult] = useState<TariffCalculateResult | null>(
    null
  );
  const [calcConditions, setCalcConditions] = useState<Set<string>>(new Set());

  const { data: tariffs, isLoading } = useQuery({
    queryKey: ["course-tariffs"],
    queryFn: () => tariffService.list(true),
  });

  const createMut = useMutation({
    mutationFn: (payload: EditorState) =>
      tariffService.create({
        name: payload.name,
        description: payload.description || undefined,
        basePrice: payload.basePrice.replace(/\D+/g, "") || "0",
        monthCount: payload.monthCount,
        startMonth: payload.startMonth,
        smsEnabled: payload.smsEnabled,
        isActive: payload.isActive,
        discounts: payload.discounts,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["course-tariffs"] });
      toast.success("Tarif yaratildi");
      setEditorOpen(false);
      setEditor(EMPTY_EDITOR);
    },
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { error?: string } } })?.response
        ?.data?.error;
      toast.error(msg || "Tarif yaratishda xatolik");
    },
  });

  const updateMut = useMutation({
    mutationFn: (payload: EditorState) =>
      tariffService.update(payload.id!, {
        name: payload.name,
        description: payload.description || undefined,
        basePrice: payload.basePrice.replace(/\D+/g, "") || "0",
        monthCount: payload.monthCount,
        startMonth: payload.startMonth,
        smsEnabled: payload.smsEnabled,
        isActive: payload.isActive,
        discounts: payload.discounts,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["course-tariffs"] });
      toast.success("Tarif yangilandi");
      setEditorOpen(false);
      setEditor(EMPTY_EDITOR);
    },
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { error?: string } } })?.response
        ?.data?.error;
      toast.error(msg || "Tarif yangilashda xatolik");
    },
  });

  const removeMut = useMutation({
    mutationFn: (id: string) => tariffService.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["course-tariffs"] });
      toast.success("Tarif arxivlandi");
    },
    onError: () => toast.error("O'chirishda xatolik"),
  });

  const calculateMut = useMutation({
    mutationFn: ({ id, conditions }: { id: string; conditions: string[] }) =>
      tariffService.calculate(id, conditions),
    onSuccess: (data) => setCalcResult(data),
    onError: () => toast.error("Hisoblashda xatolik"),
  });

  // ─── Editor helpers ──────────────────────────────────────────────────

  const openCreate = () => {
    setEditor(EMPTY_EDITOR);
    setEditorOpen(true);
  };

  const openEdit = (t: CourseTariff) => {
    setEditor({
      id: t.id,
      name: t.name,
      description: t.description || "",
      basePrice: t.basePrice,
      monthCount: t.monthCount,
      startMonth: t.startMonth,
      smsEnabled: t.smsEnabled,
      isActive: t.isActive,
      discounts: t.discounts || [],
    });
    setEditorOpen(true);
  };

  const submit = () => {
    if (!editor.name.trim()) {
      toast.error("Tarif nomi kiritilishi shart");
      return;
    }
    const numericPrice = parseInt(editor.basePrice.replace(/\D+/g, "") || "0", 10);
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      toast.error("Narx noto'g'ri");
      return;
    }
    if (editor.startMonth > editor.monthCount) {
      toast.error("startMonth monthCount'dan oshmasligi kerak");
      return;
    }
    if (editor.id) updateMut.mutate(editor);
    else createMut.mutate(editor);
  };

  const addDiscount = () => {
    setEditor((s) => ({
      ...s,
      discounts: [
        ...s.discounts,
        { name: "", type: "percent", value: 0 },
      ],
    }));
  };

  const updateDiscount = (idx: number, patch: Partial<TariffDiscount>) => {
    setEditor((s) => ({
      ...s,
      discounts: s.discounts.map((d, i) => (i === idx ? { ...d, ...patch } : d)),
    }));
  };

  const removeDiscount = (idx: number) => {
    setEditor((s) => ({
      ...s,
      discounts: s.discounts.filter((_, i) => i !== idx),
    }));
  };

  const sortedTariffs = useMemo(
    () =>
      (tariffs || []).slice().sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }),
    [tariffs]
  );

  const openCalculator = (tariffId: string) => {
    setCalculatorOpen(tariffId);
    setCalcConditions(new Set());
    setCalcResult(null);
    // Default: hech qanday condition qo'llanmagan holda hisoblaymiz
    calculateMut.mutate({ id: tariffId, conditions: [] });
  };

  const toggleCondition = (cond: string) => {
    const next = new Set(calcConditions);
    if (next.has(cond)) next.delete(cond);
    else next.add(cond);
    setCalcConditions(next);
    if (calculatorOpen) {
      calculateMut.mutate({
        id: calculatorOpen,
        conditions: [...next],
      });
    }
  };

  const currentCalcTariff = calculatorOpen
    ? tariffs?.find((t) => t.id === calculatorOpen)
    : null;

  // ─── Render ──────────────────────────────────────────────────────────

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-white">
            Konsultant Tariflar
          </h1>
          <p className="text-sm text-secondary mt-1 max-w-2xl">
            Online kurs tariflarini sozlang. Sotuvchi mijozga "Bugun ro'yxatdan
            o'tsangiz bepul" kabi chegirma logikasi bilan tavsiya beradi.
            Misol: 2,200,000 so'm asosiy narx, bugungi kun chegirma 100%
            → mijoz hech narsa to'lamasdan kursni boshlaydi.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus size={16} />
          Yangi tarif
        </Button>
      </div>

      {isLoading ? (
        <div className="text-sm text-secondary">Yuklanmoqda…</div>
      ) : sortedTariffs.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-8 text-center">
          <p className="text-secondary text-sm">
            Hozircha tarif yo'q. Birinchisini qo'shing.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sortedTariffs.map((t) => (
            <div
              key={t.id}
              className={`bg-card border rounded-xl p-5 ${
                t.isActive ? "border-border" : "border-border/50 opacity-60"
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <div className="font-semibold text-white text-base">
                    {t.name}
                  </div>
                  {t.description && (
                    <div className="text-xs text-secondary mt-0.5 line-clamp-2">
                      {t.description}
                    </div>
                  )}
                </div>
                {!t.isActive && (
                  <Badge variant="default" size="sm">
                    Arxivlangan
                  </Badge>
                )}
              </div>

              <div className="text-2xl font-bold text-white mb-1">
                {formatUZS(t.basePrice)} <span className="text-sm text-secondary">so'm</span>
              </div>
              <div className="text-xs text-secondary mb-3 flex items-center gap-1">
                <Calendar size={12} />
                {t.monthCount} oy
                {t.startMonth > 1 ? (
                  <span className="ml-1">({t.startMonth}-oydan boshlab)</span>
                ) : null}
              </div>

              {(t.discounts || []).length > 0 ? (
                <div className="mb-3 space-y-1">
                  <div className="text-xs uppercase tracking-wide text-secondary">
                    Chegirmalar
                  </div>
                  {t.discounts.map((d, i) => (
                    <div key={i} className="text-xs text-white flex items-center gap-1">
                      <Badge variant={d.type === "percent" ? "success" : "info"} size="sm">
                        {d.type === "percent" ? `${d.value}%` : `-${formatUZS(d.value)}`}
                      </Badge>
                      <span className="text-secondary truncate">{d.name}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-secondary mb-3">
                  Chegirmalar yo'q
                </div>
              )}

              <div className="flex items-center justify-between mt-2 pt-3 border-t border-border">
                <div className="flex items-center gap-1">
                  {t.smsEnabled ? (
                    <span title="SMS bildirishnomalari yoqilgan">
                      <Bell size={14} className="text-success" />
                    </span>
                  ) : (
                    <span title="SMS bildirishnomalari o'chirilgan">
                      <BellOff size={14} className="text-secondary" />
                    </span>
                  )}
                  <span className="text-xs text-secondary">
                    {t.smsEnabled ? "SMS yoqilgan" : "SMS o'chirilgan"}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openCalculator(t.id)}
                    className="p-1.5 rounded-lg text-accent hover:bg-accent/10 transition-colors"
                    title="Chegirma kalkulyatori"
                  >
                    <Calculator size={14} />
                  </button>
                  <button
                    onClick={() => openEdit(t)}
                    className="p-1.5 rounded-lg text-accent hover:bg-accent/10 transition-colors"
                    title="Tahrirlash"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    onClick={() => {
                      if (confirm(`"${t.name}" tarifini arxivlamoqchimisiz?`)) {
                        removeMut.mutate(t.id);
                      }
                    }}
                    className="p-1.5 rounded-lg text-danger hover:bg-danger/10 transition-colors"
                    title="Arxivlash"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ─── Editor Modal ──────────────────────────────────────────── */}
      <Modal
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editor.id ? "Tarifni tahrirlash" : "Yangi tarif"}
        size="lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-secondary mb-1">Nomi *</label>
              <input
                type="text"
                value={editor.name}
                onChange={(e) =>
                  setEditor((s) => ({ ...s, name: e.target.value }))
                }
                className="w-full px-4 py-2.5 bg-primary border border-border rounded-xl text-white"
                placeholder="Konsultant 2 oy"
                required
              />
            </div>
            <div>
              <label className="block text-sm text-secondary mb-1">
                Narx (so'm) *
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={editor.basePrice ? formatUZS(editor.basePrice) : ""}
                onChange={(e) =>
                  setEditor((s) => ({
                    ...s,
                    basePrice: e.target.value.replace(/\D+/g, ""),
                  }))
                }
                className="w-full px-4 py-2.5 bg-primary border border-border rounded-xl text-white"
                placeholder="2 200 000"
                required
              />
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
              placeholder="Tarif tafsiloti, kim uchun, qachongacha…"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm text-secondary mb-1">
                Kurs uzunligi (oy)
              </label>
              <input
                type="number"
                min={1}
                value={editor.monthCount}
                onChange={(e) =>
                  setEditor((s) => ({
                    ...s,
                    monthCount: Math.max(1, parseInt(e.target.value) || 1),
                  }))
                }
                className="w-full px-4 py-2.5 bg-primary border border-border rounded-xl text-white"
              />
            </div>
            <div>
              <label className="block text-sm text-secondary mb-1">
                Boshlash oyi
              </label>
              <input
                type="number"
                min={1}
                max={editor.monthCount}
                value={editor.startMonth}
                onChange={(e) =>
                  setEditor((s) => ({
                    ...s,
                    startMonth: Math.max(1, parseInt(e.target.value) || 1),
                  }))
                }
                className="w-full px-4 py-2.5 bg-primary border border-border rounded-xl text-white"
              />
            </div>
            <div className="flex items-end gap-3">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={editor.smsEnabled}
                  onChange={(e) =>
                    setEditor((s) => ({ ...s, smsEnabled: e.target.checked }))
                  }
                  className="w-4 h-4 accent-accent"
                />
                <span className="text-sm text-white">SMS yoqilgan</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={editor.isActive}
                  onChange={(e) =>
                    setEditor((s) => ({ ...s, isActive: e.target.checked }))
                  }
                  className="w-4 h-4 accent-accent"
                />
                <span className="text-sm text-white">Faol</span>
              </label>
            </div>
          </div>

          {/* ─── Chegirmalar ─────────────────────────────── */}
          <div className="border-t border-border pt-3 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-white">Chegirmalar</h4>
              <Button size="sm" variant="secondary" onClick={addDiscount}>
                <Plus size={14} />
                Qo'shish
              </Button>
            </div>
            {editor.discounts.length === 0 ? (
              <p className="text-xs text-secondary py-2">
                Chegirma yo'q. Misol: "Bugun ro'yxatdan o'tsangiz" — 100% chegirma.
              </p>
            ) : (
              <div className="space-y-2">
                {editor.discounts.map((d, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-2 p-2 bg-primary/30 rounded-lg"
                  >
                    <input
                      type="text"
                      value={d.name}
                      onChange={(e) =>
                        updateDiscount(idx, { name: e.target.value })
                      }
                      placeholder="Chegirma nomi"
                      className="flex-1 px-3 py-1.5 bg-primary border border-border rounded text-white text-sm"
                    />
                    <select
                      value={d.type}
                      onChange={(e) =>
                        updateDiscount(idx, {
                          type: e.target.value as "percent" | "fixed",
                        })
                      }
                      className="px-2 py-1.5 bg-primary border border-border rounded text-white text-sm"
                    >
                      <option value="percent">%</option>
                      <option value="fixed">so'm</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      max={d.type === "percent" ? 100 : undefined}
                      value={d.value}
                      onChange={(e) =>
                        updateDiscount(idx, {
                          value: Number(e.target.value) || 0,
                        })
                      }
                      className="w-24 px-2 py-1.5 bg-primary border border-border rounded text-white text-sm text-center"
                    />
                    <select
                      value={d.condition || ""}
                      onChange={(e) =>
                        updateDiscount(idx, {
                          condition: e.target.value || undefined,
                        })
                      }
                      className="px-2 py-1.5 bg-primary border border-border rounded text-white text-sm"
                      title="Qachon qo'llaniladi"
                    >
                      <option value="">Doimo</option>
                      <option value="register_today">Bugungi ro'yxatdan o'tish</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => removeDiscount(idx)}
                      className="p-1.5 text-danger hover:bg-danger/10 rounded"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-border">
            <Button variant="secondary" onClick={() => setEditorOpen(false)}>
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

      {/* ─── Kalkulyator Modal ──────────────────────────────────── */}
      <Modal
        isOpen={!!calculatorOpen}
        onClose={() => {
          setCalculatorOpen(null);
          setCalcResult(null);
        }}
        title={`Chegirma kalkulyatori — ${currentCalcTariff?.name || ""}`}
        size="md"
      >
        <div className="space-y-4">
          {currentCalcTariff && (
            <>
              <div className="bg-primary/30 rounded-xl p-3">
                <div className="text-xs text-secondary mb-1">
                  Aktiv chegirma shartlari
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={calcConditions.has("register_today")}
                    onChange={() => toggleCondition("register_today")}
                    className="w-4 h-4 accent-accent"
                  />
                  <span className="text-sm text-white">
                    Bugungi ro'yxatdan o'tish
                  </span>
                </label>
              </div>

              {calcResult ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="bg-primary/30 rounded-xl p-3 text-center">
                      <div className="text-xs text-secondary">Asosiy narx</div>
                      <div className="text-base text-white font-semibold">
                        {formatUZS(calcResult.basePrice)}
                      </div>
                    </div>
                    <div className="bg-warning/10 rounded-xl p-3 text-center">
                      <div className="text-xs text-warning">Chegirma</div>
                      <div className="text-base text-warning font-semibold">
                        −{formatUZS(calcResult.totalDiscount)}
                      </div>
                    </div>
                    <div className="bg-success/10 rounded-xl p-3 text-center">
                      <div className="text-xs text-success">To'lash</div>
                      <div className="text-base text-success font-semibold">
                        {formatUZS(calcResult.finalPrice)}
                      </div>
                    </div>
                  </div>

                  {calcResult.appliedDiscounts.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-xs uppercase tracking-wide text-secondary">
                        Qo'llangan chegirmalar
                      </div>
                      {calcResult.appliedDiscounts.map((d, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="text-white">{d.name}</span>
                          <span className="text-secondary">
                            −{formatUZS(d.applied)} so'm
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="bg-primary/30 rounded-xl p-3">
                    <div className="text-xs text-secondary mb-1">
                      Kurs trayektoriyasi
                    </div>
                    <div className="text-sm text-white">
                      {calcResult.trajectory.startMonth}-oydan{" "}
                      {calcResult.trajectory.endMonth}-oygacha (
                      {calcResult.trajectory.monthCount} oy)
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-sm text-secondary text-center py-4">
                  Hisoblanmoqda...
                </div>
              )}
            </>
          )}
        </div>
      </Modal>
    </div>
  );
};

export default TariffsPage;
