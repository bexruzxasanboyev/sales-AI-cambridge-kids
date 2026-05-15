// EDIT-039 — Office Regions admin sahifasi.
//
// Admin kompaniyaning ofis viloyatlarini sozlaydi (Toshkent, Samarqand…).
// Sotuvchi suhbat paytida mijoz viloyatiga qarab "Ofisimizga keling" yoki
// "Onlayn taklif" tavsiyasini ko'radi.
//
// Mijoz viloyatlari statistikasi ham shu yerda — kompaniya qaysi
// viloyatlardan ko'p lid oladi, qaysi viloyatda ofisi yo'q.

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  Plus,
  Pencil,
  Trash2,
  MapPin,
  Phone,
  Globe,
  Building2,
  Users,
} from "lucide-react";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import Badge from "../../components/ui/Badge";
import {
  geoService,
  type OfficeRegion,
  type OfferType,
} from "../../services/geo.service";

interface EditorState {
  id?: string;
  region: string;
  address: string;
  contact: string;
  offerType: OfferType;
  note: string;
  isActive: boolean;
}

const EMPTY_EDITOR: EditorState = {
  region: "",
  address: "",
  contact: "",
  offerType: "office_visit",
  note: "",
  isActive: true,
};

const offerTypeLabel: Record<OfferType, string> = {
  office_visit: "Ofisga keling",
  online_only: "Faqat onlayn",
  both: "Onlayn yoki ofis",
};

const offerTypeColor: Record<OfferType, "success" | "info" | "warning"> = {
  office_visit: "success",
  online_only: "info",
  both: "warning",
};

const OfficeRegionsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editor, setEditor] = useState<EditorState>(EMPTY_EDITOR);

  const { data: regions, isLoading } = useQuery({
    queryKey: ["office-regions"],
    queryFn: () => geoService.listOffices(true),
  });

  const { data: regionsList } = useQuery({
    queryKey: ["uzbekistan-regions"],
    queryFn: () => geoService.getRegionsList(),
  });

  const { data: stats } = useQuery({
    queryKey: ["region-stats"],
    queryFn: () => geoService.getStats(),
  });

  const createMut = useMutation({
    mutationFn: (payload: EditorState) =>
      geoService.createOffice({
        region: payload.region,
        address: payload.address || undefined,
        contact: payload.contact || undefined,
        offerType: payload.offerType,
        note: payload.note || undefined,
        isActive: payload.isActive,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["office-regions"] });
      queryClient.invalidateQueries({ queryKey: ["region-stats"] });
      toast.success("Ofis qo'shildi");
      setEditorOpen(false);
      setEditor(EMPTY_EDITOR);
    },
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { error?: string } } })?.response
        ?.data?.error;
      toast.error(msg || "Qo'shishda xatolik");
    },
  });

  const updateMut = useMutation({
    mutationFn: (payload: EditorState) =>
      geoService.updateOffice(payload.id!, {
        region: payload.region,
        address: payload.address || undefined,
        contact: payload.contact || undefined,
        offerType: payload.offerType,
        note: payload.note || undefined,
        isActive: payload.isActive,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["office-regions"] });
      queryClient.invalidateQueries({ queryKey: ["region-stats"] });
      toast.success("Yangilandi");
      setEditorOpen(false);
      setEditor(EMPTY_EDITOR);
    },
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { error?: string } } })?.response
        ?.data?.error;
      toast.error(msg || "Yangilashda xatolik");
    },
  });

  const removeMut = useMutation({
    mutationFn: (id: string) => geoService.removeOffice(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["office-regions"] });
      queryClient.invalidateQueries({ queryKey: ["region-stats"] });
      toast.success("Arxivlandi");
    },
    onError: () => toast.error("O'chirishda xatolik"),
  });

  const openCreate = () => {
    setEditor(EMPTY_EDITOR);
    setEditorOpen(true);
  };

  const openEdit = (r: OfficeRegion) => {
    setEditor({
      id: r.id,
      region: r.region,
      address: r.address || "",
      contact: r.contact || "",
      offerType: r.offerType,
      note: r.note || "",
      isActive: r.isActive,
    });
    setEditorOpen(true);
  };

  const submit = () => {
    if (!editor.region.trim()) {
      toast.error("Viloyat tanlanishi shart");
      return;
    }
    if (editor.id) updateMut.mutate(editor);
    else createMut.mutate(editor);
  };

  const sortedRegions = useMemo(
    () =>
      (regions || []).slice().sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        return a.region.localeCompare(b.region);
      }),
    [regions]
  );

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-white">
            Ofis Viloyatlari va Geo Taklif
          </h1>
          <p className="text-sm text-secondary mt-1 max-w-2xl">
            Kompaniyaning ofislarini viloyatlarga biriktiring. Mijoz Toshkentdan
            bo'lsa va sizning Toshkentda ofisingiz bor — "Ofisimizga keling"
            taklif beriladi. Boshqa viloyatdan bo'lsa, onlayn kurs taklif qilinadi.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus size={16} />
          Ofis qo'shish
        </Button>
      </div>

      {/* ─── Statistik kartalar ─────────────────────────────────────── */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="bg-card border border-border rounded-xl p-4 flex items-center gap-3">
            <Users size={20} className="text-accent" />
            <div>
              <div className="text-xs text-secondary">Jami mijozlar</div>
              <div className="text-2xl font-bold text-white">
                {stats.totalClients}
              </div>
            </div>
          </div>
          <div className="bg-card border border-border rounded-xl p-4 flex items-center gap-3">
            <MapPin size={20} className="text-success" />
            <div>
              <div className="text-xs text-secondary">Viloyatlar (mijozli)</div>
              <div className="text-2xl font-bold text-white">
                {stats.totalRegions}
              </div>
            </div>
          </div>
          <div className="bg-card border border-border rounded-xl p-4 flex items-center gap-3">
            <Building2 size={20} className="text-info" />
            <div>
              <div className="text-xs text-secondary">Sizning ofislaringiz</div>
              <div className="text-2xl font-bold text-white">
                {stats.officesCount}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Viloyat statistikasi ──────────────────────────────────── */}
      {stats && stats.stats.length > 0 && (
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-border">
            <h3 className="text-sm font-semibold text-white">
              Viloyatlar bo'yicha taqsimot
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-secondary">
                  <th className="text-left px-4 py-2 font-medium">Viloyat</th>
                  <th className="text-center px-4 py-2 font-medium">Mijozlar</th>
                  <th className="text-center px-4 py-2 font-medium">Ofis bor?</th>
                  <th className="text-left px-4 py-2 font-medium">Taklif</th>
                </tr>
              </thead>
              <tbody>
                {stats.stats.map((s) => (
                  <tr
                    key={s.region}
                    className="border-b border-border last:border-b-0"
                  >
                    <td className="px-4 py-2 text-white">{s.region}</td>
                    <td className="px-4 py-2 text-center text-white">
                      {s.clientCount}
                    </td>
                    <td className="px-4 py-2 text-center">
                      {s.hasOffice ? (
                        <Badge variant="success" size="sm">
                          Ha
                        </Badge>
                      ) : (
                        <Badge variant="default" size="sm">
                          Yo'q
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-2">
                      <Badge variant={offerTypeColor[s.offerType]} size="sm">
                        {offerTypeLabel[s.offerType]}
                      </Badge>
                      {s.officeAddress && (
                        <span className="ml-2 text-xs text-secondary">
                          {s.officeAddress}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── Ofislar ro'yxati ───────────────────────────────────────── */}
      <div>
        <h3 className="text-sm font-semibold text-white mb-2">
          Sizning Ofislaringiz
        </h3>
        {isLoading ? (
          <div className="text-sm text-secondary">Yuklanmoqda…</div>
        ) : sortedRegions.length === 0 ? (
          <div className="bg-card border border-border rounded-xl p-8 text-center">
            <p className="text-secondary text-sm">
              Hozircha ofis qo'shilmagan. Birinchisini qo'shing.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {sortedRegions.map((r) => (
              <div
                key={r.id}
                className={`bg-card border rounded-xl p-4 ${
                  r.isActive ? "border-border" : "border-border/50 opacity-60"
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <MapPin size={16} className="text-accent" />
                    <span className="font-semibold text-white">{r.region}</span>
                  </div>
                  <Badge variant={offerTypeColor[r.offerType]} size="sm">
                    {offerTypeLabel[r.offerType]}
                  </Badge>
                </div>
                {r.address && (
                  <div className="text-xs text-secondary mb-1 flex items-start gap-1">
                    <Building2 size={11} className="mt-0.5 shrink-0" />
                    <span>{r.address}</span>
                  </div>
                )}
                {r.contact && (
                  <div className="text-xs text-secondary mb-1 flex items-center gap-1">
                    <Phone size={11} />
                    <span>{r.contact}</span>
                  </div>
                )}
                {r.note && (
                  <div className="text-xs text-secondary mt-2 italic">
                    {r.note}
                  </div>
                )}
                <div className="flex justify-end gap-1 mt-3 pt-2 border-t border-border">
                  <button
                    onClick={() => openEdit(r)}
                    className="p-1.5 rounded-lg text-accent hover:bg-accent/10 transition-colors"
                    title="Tahrirlash"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    onClick={() => {
                      if (
                        confirm(`${r.region} ofisini arxivlamoqchimisiz?`)
                      ) {
                        removeMut.mutate(r.id);
                      }
                    }}
                    className="p-1.5 rounded-lg text-danger hover:bg-danger/10 transition-colors"
                    title="Arxivlash"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ─── Editor Modal ──────────────────────────────────────────── */}
      <Modal
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editor.id ? "Ofisni tahrirlash" : "Yangi ofis"}
        size="md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm text-secondary mb-1">
              Viloyat *
            </label>
            <select
              value={editor.region}
              onChange={(e) =>
                setEditor((s) => ({ ...s, region: e.target.value }))
              }
              className="w-full px-4 py-2.5 bg-primary border border-border rounded-xl text-white"
              required
            >
              <option value="">— Tanlang —</option>
              {(regionsList || []).map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm text-secondary mb-1">
              Manzil
            </label>
            <input
              type="text"
              value={editor.address}
              onChange={(e) =>
                setEditor((s) => ({ ...s, address: e.target.value }))
              }
              className="w-full px-4 py-2.5 bg-primary border border-border rounded-xl text-white"
              placeholder="Masalan: Yunusobod-3, 5-uy"
            />
          </div>

          <div>
            <label className="block text-sm text-secondary mb-1">
              Kontakt (telefon yoki email)
            </label>
            <input
              type="text"
              value={editor.contact}
              onChange={(e) =>
                setEditor((s) => ({ ...s, contact: e.target.value }))
              }
              className="w-full px-4 py-2.5 bg-primary border border-border rounded-xl text-white"
              placeholder="+998 90 123 45 67"
            />
          </div>

          <div>
            <label className="block text-sm text-secondary mb-1">
              Taklif turi *
            </label>
            <select
              value={editor.offerType}
              onChange={(e) =>
                setEditor((s) => ({
                  ...s,
                  offerType: e.target.value as OfferType,
                }))
              }
              className="w-full px-4 py-2.5 bg-primary border border-border rounded-xl text-white"
            >
              <option value="office_visit">
                Ofisga keling (mavjud ofis)
              </option>
              <option value="online_only">Faqat onlayn (vakil yo'q)</option>
              <option value="both">Onlayn yoki ofis (tanlov)</option>
            </select>
          </div>

          <div>
            <label className="block text-sm text-secondary mb-1">
              Qo'shimcha eslatma
            </label>
            <textarea
              value={editor.note}
              onChange={(e) =>
                setEditor((s) => ({ ...s, note: e.target.value }))
              }
              rows={2}
              className="w-full px-4 py-2.5 bg-primary border border-border rounded-xl text-white resize-none"
              placeholder="Masalan: 1-qavat, soat 9:00-21:00 ochiq"
            />
          </div>

          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={editor.isActive}
              onChange={(e) =>
                setEditor((s) => ({ ...s, isActive: e.target.checked }))
              }
              className="w-4 h-4 accent-accent"
            />
            <span className="text-sm text-white">Faol (sotuvchilar ko'radi)</span>
          </label>

          <div className="flex justify-end gap-3 pt-2 border-t border-border">
            <Button variant="secondary" onClick={() => setEditorOpen(false)}>
              Bekor qilish
            </Button>
            <Button
              type="submit"
              loading={createMut.isPending || updateMut.isPending}
            >
              <Globe size={14} />
              {editor.id ? "Saqlash" : "Qo'shish"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default OfficeRegionsPage;
