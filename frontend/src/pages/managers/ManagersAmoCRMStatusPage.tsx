// EDIT-041 — Manager AmoCRM bog'lanish status admin sahifasi.
//
// Admin har menejer AmoCRM akkauntiga ulanganligini ko'radi.
// Filter: "Hammasi" / "Ulanganlar" / "Ulanmaganlar".
//
// Bog'lanish manbai (linkSource):
//   - amocrm_sync — Manager.id `amo_xxx` formatida (sof AmoCRM sync)
//   - sales_lead — SalesLead'da amocrmUserId orqali bog'langan
//   - manual — Audio yozuvlari bor, lekin AmoCRM'da topilmagan
//   - none — Hech qanday aloqasi yo'q

import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Search,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Link2,
  Link2Off,
  RefreshCw,
} from "lucide-react";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import {
  managerAmocrmStatusService,
  type ManagerAmoStatus,
  type LinkSource,
} from "../../services/manager-amocrm-status.service";

type FilterMode = "all" | "connected" | "disconnected";

const linkSourceLabel = (src: LinkSource): { label: string; variant: "success" | "info" | "warning" | "default" } => {
  switch (src) {
    case "amocrm_sync":
      return { label: "AmoCRM Sync", variant: "success" };
    case "sales_lead":
      return { label: "SalesLead orqali", variant: "info" };
    case "manual":
      return { label: "Manual", variant: "warning" };
    case "none":
      return { label: "Bog'lanmagan", variant: "default" };
  }
};

const formatDate = (iso: string | null): string => {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString("uz-UZ", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

const daysAgo = (iso: string | null): string => {
  if (!iso) return "—";
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24));
  if (days === 0) return "Bugun";
  if (days === 1) return "Kecha";
  if (days < 30) return `${days} kun oldin`;
  if (days < 365) return `${Math.floor(days / 30)} oy oldin`;
  return `${Math.floor(days / 365)} yil oldin`;
};

const ManagersAmoCRMStatusPage: React.FC = () => {
  const [filter, setFilter] = useState<FilterMode>("all");
  const [search, setSearch] = useState("");
  const [includeInactive, setIncludeInactive] = useState(false);

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["managers-amocrm-status", filter, includeInactive],
    queryFn: () =>
      managerAmocrmStatusService.list({ filter, includeInactive }),
  });

  const filteredManagers = useMemo(() => {
    if (!data?.managers) return [];
    if (!search.trim()) return data.managers;
    const q = search.toLowerCase();
    return data.managers.filter(
      (m) =>
        m.managerName.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.amocrmUserId || "").toLowerCase().includes(q)
    );
  }, [data?.managers, search]);

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-white">
            AmoCRM Bog'lanish Statusi
          </h1>
          <p className="text-sm text-secondary mt-1 max-w-2xl">
            Har menejer AmoCRM akkauntiga ulanganligini tekshiring.
            Ulanmagan menejerlarning sotuvlari avtomatik tracking qilinmaydi —
            ularni AmoCRM'ga bog'lash uchun /api/managers/sync-bitrix ishga
            tushiring.
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={() => refetch()}
          loading={isFetching}
        >
          <RefreshCw size={14} />
          Yangilash
        </Button>
      </div>

      {/* ─── Statistik Kartochkalar ──────────────────────────────────── */}
      {data && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="bg-card border border-border rounded-xl p-4">
            <div className="text-xs text-secondary mb-1">Jami menejerlar</div>
            <div className="text-2xl font-bold text-white">{data.total}</div>
          </div>
          <div className="bg-card border border-success/30 rounded-xl p-4">
            <div className="text-xs text-success mb-1 flex items-center gap-1">
              <CheckCircle2 size={12} /> Ulanganlar
            </div>
            <div className="text-2xl font-bold text-success">
              {data.connected}
            </div>
            <div className="text-xs text-secondary">
              {data.total > 0
                ? `${Math.round((data.connected / data.total) * 100)}%`
                : "0%"}
            </div>
          </div>
          <div className="bg-card border border-danger/30 rounded-xl p-4">
            <div className="text-xs text-danger mb-1 flex items-center gap-1">
              <XCircle size={12} /> Ulanmaganlar
            </div>
            <div className="text-2xl font-bold text-danger">
              {data.disconnected}
            </div>
            <div className="text-xs text-secondary">
              {data.total > 0
                ? `${Math.round((data.disconnected / data.total) * 100)}%`
                : "0%"}
            </div>
          </div>
        </div>
      )}

      {/* ─── Filterlar ──────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-3 bg-card border border-border rounded-xl p-3">
        <div className="flex items-center gap-1">
          {(["all", "connected", "disconnected"] as FilterMode[]).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                filter === f
                  ? "bg-accent text-white"
                  : "text-secondary hover:text-white hover:bg-primary/50"
              }`}
            >
              {f === "all" && "Hammasi"}
              {f === "connected" && "Ulanganlar"}
              {f === "disconnected" && "Ulanmaganlar"}
            </button>
          ))}
        </div>
        <div className="flex-1 max-w-md relative">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Menejer nomi, email yoki AmoCRM ID..."
            className="w-full pl-9 pr-3 py-2 bg-primary border border-border rounded-lg text-white text-sm"
          />
        </div>
        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={includeInactive}
            onChange={(e) => setIncludeInactive(e.target.checked)}
            className="w-4 h-4 accent-accent"
          />
          <span className="text-sm text-white">Faolsizlarni ham ko'rsat</span>
        </label>
      </div>

      {/* ─── Jadval ─────────────────────────────────────────────────── */}
      {isLoading ? (
        <div className="text-sm text-secondary">Yuklanmoqda…</div>
      ) : filteredManagers.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-8 text-center">
          <p className="text-secondary text-sm">
            Filterga mos menejer topilmadi.
          </p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-secondary">
                  <th className="text-left px-4 py-3 font-medium">Menejer</th>
                  <th className="text-left px-4 py-3 font-medium">Status</th>
                  <th className="text-left px-4 py-3 font-medium">Manba</th>
                  <th className="text-center px-4 py-3 font-medium">
                    AmoCRM ID
                  </th>
                  <th className="text-center px-4 py-3 font-medium">
                    Lidlar
                  </th>
                  <th className="text-center px-4 py-3 font-medium">
                    Qo'ng'iroqlar
                  </th>
                  <th className="text-left px-4 py-3 font-medium">
                    Oxirgi aktivlik
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredManagers.map((m: ManagerAmoStatus) => {
                  const src = linkSourceLabel(m.linkSource);
                  return (
                    <tr
                      key={m.managerId}
                      className="border-b border-border last:border-b-0 hover:bg-primary/30"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div>
                            <div className="text-white font-medium flex items-center gap-2">
                              {m.managerName}
                              {!m.isActive && (
                                <Badge variant="default" size="sm">
                                  Faolsiz
                                </Badge>
                              )}
                            </div>
                            <div className="text-xs text-secondary">
                              {m.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {m.isLinkedToAmoCRM ? (
                          <Badge variant="success" size="sm">
                            <span className="inline-flex items-center gap-1">
                              <Link2 size={11} />
                              Ulangan
                            </span>
                          </Badge>
                        ) : (
                          <Badge variant="danger" size="sm">
                            <span className="inline-flex items-center gap-1">
                              <Link2Off size={11} />
                              Ulanmagan
                            </span>
                          </Badge>
                        )}
                        {m.warning && (
                          <div className="text-xs text-warning mt-1 flex items-center gap-1">
                            <AlertTriangle size={11} />
                            {m.warning}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={src.variant} size="sm">
                          {src.label}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-xs">
                        {m.amocrmUserId || (
                          <span className="text-secondary">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={
                            m.salesLeadCount > 0 ? "text-white" : "text-secondary"
                          }
                        >
                          {m.salesLeadCount}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={
                            m.audioFileCount > 0 ? "text-white" : "text-secondary"
                          }
                        >
                          {m.audioFileCount}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-sm text-white">
                          {daysAgo(m.lastActivityAt)}
                        </div>
                        <div className="text-xs text-secondary">
                          {formatDate(m.lastActivityAt)}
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
    </div>
  );
};

export default ManagersAmoCRMStatusPage;
