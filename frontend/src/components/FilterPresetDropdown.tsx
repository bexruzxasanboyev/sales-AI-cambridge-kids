// EDIT-005 — FilterPresetDropdown: qayta ishlatiluvchi saqlangan filter dropdown
//
// Foydalanish:
//   <FilterPresetDropdown
//     pageContext="sales"
//     currentCriteria={{ pipelineIds, sourceIds, managerIds, ... }}
//     onApply={(criteria) => {
//       setSelectedPipelines(criteria.pipelineIds || []);
//       setSelectedSources(criteria.sourceIds || []);
//       // ...
//     }}
//   />
//
// Funksionallik:
//  - Saqlangan preset'lar ro'yxati (user + shared)
//  - "Yangi saqlash" — joriy filter state'idan preset yaratish (name + isShared)
//  - "Yuklash" — preset criteria'ni parent state'ga qaytarish (onApply)
//  - "O'chirish" — o'z preseti yoki adminning shared preseti
//
// Admin (userRole === "company") "Boshqalarga ko'rsatish" toggle'ni ko'radi.

import React, { useEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Bookmark, BookmarkPlus, X, Trash2, Check, Share2 } from "lucide-react";
import {
  filterPresetService,
  FilterPreset,
  FilterPresetPageContext,
  FilterPresetCriteria,
} from "../services/filter-preset.service";
import { useAuth } from "../store/authStore";

interface Props {
  pageContext: FilterPresetPageContext;
  currentCriteria: FilterPresetCriteria;
  onApply: (criteria: FilterPresetCriteria) => void;
  // Filter qo'llanganmi (tugma aktiv/yoqilgan ko'rsatish uchun)
  hasFiltersApplied?: boolean;
  // Tashqi tugma styling (Filter button'ga o'xshash)
  className?: string;
}

const FilterPresetDropdown: React.FC<Props> = ({
  pageContext,
  currentCriteria,
  onApply,
  hasFiltersApplied = false,
  className = "",
}) => {
  const { userRole } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [saveShared, setSaveShared] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  // Tashqariga bosish bilan yopish
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  // Preset'lar ro'yxati
  const { data: presets = [], isLoading } = useQuery({
    queryKey: ["filter-presets", pageContext],
    queryFn: () => filterPresetService.list(pageContext),
    staleTime: 30_000,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      filterPresetService.create({
        name: saveName.trim(),
        pageContext,
        criteria: currentCriteria,
        isShared: saveShared && userRole === "company",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["filter-presets", pageContext] });
      toast.success("Filter saqlandi");
      setShowSaveModal(false);
      setSaveName("");
      setSaveShared(false);
    },
    onError: (e: unknown) => {
      const msg = e instanceof Error ? e.message : "Saqlashda xatolik";
      toast.error(msg);
    },
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => filterPresetService.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["filter-presets", pageContext] });
      toast.success("Preset o'chirildi");
    },
    onError: (e: unknown) => {
      const msg = e instanceof Error ? e.message : "O'chirishda xatolik";
      toast.error(msg);
    },
  });

  const shareMutation = useMutation({
    mutationFn: (preset: FilterPreset) =>
      filterPresetService.share(preset.id, !preset.isShared),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["filter-presets", pageContext] });
      toast.success("Yangilandi");
    },
    onError: (e: unknown) => {
      const msg = e instanceof Error ? e.message : "Xatolik";
      toast.error(msg);
    },
  });

  const handleApply = (preset: FilterPreset) => {
    onApply(preset.criteria || {});
    setOpen(false);
    toast.success(`"${preset.name}" yuklandi`);
  };

  const handleSaveClick = () => {
    setOpen(false);
    setSaveName("");
    setSaveShared(false);
    setShowSaveModal(true);
  };

  const handleSaveSubmit = () => {
    const name = saveName.trim();
    if (!name) {
      toast.error("Preset nomini kiriting");
      return;
    }
    createMutation.mutate();
  };

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all"
        style={{
          backgroundColor: open || presets.length > 0 ? "rgba(59, 94, 245, 0.15)" : "transparent",
          color: open || presets.length > 0 ? "#3b5ef5" : "var(--text-secondary)",
        }}
        title="Saqlangan filtrlar"
      >
        <Bookmark size={14} />
        <span className="hidden sm:inline">Saqlanganlar</span>
        {presets.length > 0 && (
          <span
            className="inline-flex items-center justify-center text-[10px] font-bold rounded-full px-1.5"
            style={{
              backgroundColor: "rgba(59, 94, 245, 0.25)",
              color: "#3b5ef5",
              minWidth: 18,
              height: 16,
            }}
          >
            {presets.length}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 top-full mt-2 z-50 rounded-2xl shadow-2xl border overflow-hidden"
          style={{
            backgroundColor: "var(--color-card-bg)",
            borderColor: "var(--color-border)",
            width: 320,
          }}
        >
          {/* Header */}
          <div
            className="flex items-center justify-between px-4 py-3 border-b"
            style={{ borderColor: "var(--color-border)" }}
          >
            <span className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
              Saqlangan filtrlar
            </span>
            <button
              onClick={() => setOpen(false)}
              className="p-1 rounded hover:opacity-70"
              style={{ color: "var(--text-secondary)" }}
            >
              <X size={16} />
            </button>
          </div>

          {/* Save current button */}
          <div
            className="px-3 py-2 border-b"
            style={{ borderColor: "var(--color-border)" }}
          >
            <button
              onClick={handleSaveClick}
              disabled={!hasFiltersApplied}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              style={{
                backgroundColor: hasFiltersApplied ? "#3b5ef5" : "rgba(255,255,255,0.06)",
                color: hasFiltersApplied ? "#fff" : "var(--text-secondary)",
              }}
              title={
                hasFiltersApplied
                  ? "Joriy filter sozlamasini saqlash"
                  : "Avval filter qo'llang"
              }
            >
              <BookmarkPlus size={13} />
              Yangi saqlash
            </button>
          </div>

          {/* Presets list */}
          <div className="max-h-72 overflow-y-auto py-1">
            {isLoading && (
              <div
                className="py-6 text-center text-xs"
                style={{ color: "var(--text-secondary)" }}
              >
                Yuklanmoqda...
              </div>
            )}
            {!isLoading && presets.length === 0 && (
              <div
                className="py-6 text-center text-xs"
                style={{ color: "var(--text-secondary)" }}
              >
                Hali saqlangan filter yo'q
              </div>
            )}
            {!isLoading &&
              presets.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center gap-1 px-3 py-2 hover:bg-white/5 cursor-pointer group"
                  onClick={() => handleApply(p)}
                >
                  <div className="flex-1 min-w-0">
                    <div
                      className="text-xs font-medium truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {p.name}
                    </div>
                    {p.isShared && (
                      <div className="text-[10px] flex items-center gap-1" style={{ color: "#22c55e" }}>
                        <Share2 size={9} />
                        Umumiy (shared)
                      </div>
                    )}
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleApply(p);
                    }}
                    className="p-1.5 rounded hover:bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Yuklash"
                    style={{ color: "#22c55e" }}
                  >
                    <Check size={13} />
                  </button>
                  {userRole === "company" && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        shareMutation.mutate(p);
                      }}
                      className="p-1.5 rounded hover:bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity"
                      title={p.isShared ? "Shared'dan olib tashlash" : "Boshqalarga ko'rsatish"}
                      style={{ color: p.isShared ? "#22c55e" : "var(--text-secondary)" }}
                    >
                      <Share2 size={13} />
                    </button>
                  )}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (window.confirm(`"${p.name}" preseti o'chirilsinmi?`)) {
                        removeMutation.mutate(p.id);
                      }
                    }}
                    className="p-1.5 rounded hover:bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity"
                    title="O'chirish"
                    style={{ color: "#ef4444" }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Save modal */}
      {showSaveModal && (
        <>
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            style={{ zIndex: 99998 }}
            onClick={() => setShowSaveModal(false)}
          />
          <div
            className="fixed inset-0 flex items-center justify-center pointer-events-none"
            style={{ zIndex: 99999 }}
          >
            <div
              className="pointer-events-auto rounded-xl p-5 w-full max-w-md mx-4 border"
              style={{
                backgroundColor: "var(--color-card-bg)",
                borderColor: "var(--color-border)",
              }}
            >
              <div className="flex items-center justify-between mb-4">
                <h3
                  className="text-base font-semibold"
                  style={{ color: "var(--text-primary)" }}
                >
                  Filter sozlamasini saqlash
                </h3>
                <button
                  onClick={() => setShowSaveModal(false)}
                  className="p-1"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <X size={18} />
                </button>
              </div>

              <label
                className="block text-xs font-medium mb-1.5"
                style={{ color: "var(--text-secondary)" }}
              >
                Nomi
              </label>
              <input
                type="text"
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                placeholder="masalan: 40-potok bugungi formada"
                autoFocus
                maxLength={200}
                className="w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-1 focus:ring-accent"
                style={{
                  backgroundColor: "transparent",
                  borderColor: "var(--color-border)",
                  color: "var(--text-primary)",
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSaveSubmit();
                }}
              />

              {userRole === "company" && (
                <label className="flex items-center gap-2 mt-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={saveShared}
                    onChange={(e) => setSaveShared(e.target.checked)}
                    className="rounded"
                  />
                  <span
                    className="text-xs"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Boshqalar ham ko'rsin (umumiy)
                  </span>
                </label>
              )}

              <div className="flex items-center justify-end gap-2 mt-5">
                <button
                  onClick={() => setShowSaveModal(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Bekor qilish
                </button>
                <button
                  onClick={handleSaveSubmit}
                  disabled={createMutation.isPending || !saveName.trim()}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50"
                  style={{
                    backgroundColor: "#3b5ef5",
                    color: "#ffffff",
                  }}
                >
                  {createMutation.isPending ? "Saqlanmoqda..." : "Saqlash"}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default FilterPresetDropdown;
