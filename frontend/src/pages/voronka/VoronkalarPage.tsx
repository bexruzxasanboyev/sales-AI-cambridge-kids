import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { voronkaService, PipelineStats } from "../../services/voronka.service";
import { audioService } from "../../services/audio.service";
import { managersService } from "../../services/managers.service";
import { salesService } from "../../services/sales.service";
import { SkeletonCardGrid } from "../../components/ui/Skeleton";
import Badge from "../../components/ui/Badge";
import {
  GitBranch,
  Archive,
  RefreshCw,
  LayoutGrid,
  List,
  Eye,
  EyeOff,
  Filter as FilterIcon,
  X,
  PieChart,
  ClipboardList,
} from "lucide-react";
import { useAuth } from "../../store/authStore";
import toast from "react-hot-toast";
import VoronkaSourceTab from "./VoronkaSourceTab";
import VoronkaFollowupTab from "./VoronkaFollowupTab";
import FilterPresetDropdown from "../../components/FilterPresetDropdown";

type FilterType = "active" | "archived" | "all";
type ViewType = "card" | "table";
type PeriodKey = "today" | "week" | "month" | "all";
// EDIT-025+026+028 — top-level voronka tablari
type TopTab = "all" | "source" | "followup";

const scoreColor = (score: number): string => {
  if (score >= 80) return "text-green-400";
  if (score >= 50) return "text-yellow-400";
  return "text-red-400";
};

const scoreBgColor = (score: number): string => {
  if (score >= 80) return "bg-green-400";
  if (score >= 50) return "bg-yellow-400";
  return "bg-red-400";
};

/* ---- Card View ---- */
const PipelineCard: React.FC<{
  pipeline: PipelineStats;
  onArchiveToggle: (name: string) => void;
  archiving: boolean;
}> = ({ pipeline, onArchiveToggle, archiving }) => {
  const navigate = useNavigate();
  const { userRole } = useAuth();
  const isAdmin = userRole === "company";
  const [showAmt, setShowAmt] = useState(false);
  const conversion = pipeline.totalCalls > 0
    ? ((pipeline.sotuv / pipeline.totalCalls) * 100).toFixed(1)
    : "0.0";

  return (
    <div
      className={`bg-card border border-border rounded-xl p-3 md:p-5 transition-all duration-200 hover:shadow-lg hover:shadow-accent/5 ${
        pipeline.isArchived ? "opacity-50" : "hover:border-accent/50"
      }`}
    >
      <div className="flex items-center gap-3 mb-4">
        <div
          className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center cursor-pointer"
          onClick={() => navigate(`/voronka/${encodeURIComponent(pipeline.name)}`)}
        >
          <GitBranch size={20} className="text-accent" />
        </div>
        <h3
          className="text-lg font-bold text-white truncate flex-1 cursor-pointer"
          onClick={() => navigate(`/voronka/${encodeURIComponent(pipeline.name)}`)}
        >
          {pipeline.name}
        </h3>
        {pipeline.isArchived && (
          <Badge variant="warning" size="sm">Arxiv</Badge>
        )}
      </div>

      {pipeline.totalCalls === 0 ? (
        <div
          className="flex items-center justify-center py-8 mb-4 cursor-pointer"
          onClick={() => navigate(`/voronka/${encodeURIComponent(pipeline.name)}`)}
        >
          <p className="text-secondary text-sm text-center">Bu voronkada hali leadlar yo'q</p>
        </div>
      ) : (
        <>
          <div
            className="grid grid-cols-3 gap-3 mb-4 cursor-pointer"
            onClick={() => navigate(`/voronka/${encodeURIComponent(pipeline.name)}`)}
          >
            <StatItem label="Jami" value={pipeline.totalCalls} />
            <StatItem label="Tahlil" value={pipeline.analyzedCalls} />
            <StatItem label="1-Qo'ng'iroq" value={pipeline.birinchiQongiroq} />
            <StatItem label="Qayta" value={pipeline.qayta} />
            <StatItem label="Sotuv" value={pipeline.sotuv} />
            <StatItem label="Boshqa" value={pipeline.boshqa} />
          </div>

          <div
            className="flex items-center justify-between mb-3 cursor-pointer"
            onClick={() => navigate(`/voronka/${encodeURIComponent(pipeline.name)}`)}
          >
            <div className="flex items-center gap-2">
              <span className="text-sm text-secondary">Ball:</span>
              <span className={`text-lg font-bold ${scoreColor(pipeline.avgScore)}`}>
                {pipeline.avgScore.toFixed(1)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-secondary">Konversiya:</span>
              <span className="text-lg font-bold text-white">{conversion}%</span>
            </div>
          </div>

          <div
            className="w-full h-2 rounded-full bg-primary overflow-hidden mb-3 cursor-pointer"
            onClick={() => navigate(`/voronka/${encodeURIComponent(pipeline.name)}`)}
          >
            <div
              className={`h-full rounded-full transition-all duration-500 ${scoreBgColor(pipeline.avgScore)}`}
              style={{ width: `${Math.min(parseFloat(conversion), 100)}%` }}
            />
          </div>
          {/* Sotuv summasi */}
          {(pipeline as any).saleAmount > 0 && (
            <div className="flex items-center gap-1.5 mb-3">
              <span className="text-xs text-secondary">Summa:</span>
              <button onClick={(e) => { e.stopPropagation(); setShowAmt(!showAmt); }} className="hover:opacity-70">
                {showAmt ? <EyeOff size={12} className="text-secondary" /> : <Eye size={12} className="text-secondary" />}
              </button>
              <span className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                {showAmt ? `${((pipeline as any).saleAmount || 0).toLocaleString()} so'm` : "••••••"}
              </span>
            </div>
          )}
        </>
      )}

      {isAdmin && (
        <div className="flex items-center pt-3 border-t border-border">
          <button
            onClick={(e) => { e.stopPropagation(); onArchiveToggle(pipeline.name); }}
            disabled={archiving}
            className="px-2.5 py-1 text-xs font-medium rounded-md bg-warning/10 text-warning hover:bg-warning/20 border border-warning/20 transition-colors flex items-center gap-1.5"
          >
            <Archive size={12} />
            {pipeline.isArchived ? "Faollashtirish" : "Arxivlash"}
          </button>
        </div>
      )}
    </div>
  );
};

const StatItem: React.FC<{ label: string; value: number }> = ({ label, value }) => (
  <div className="bg-primary/50 rounded-lg px-3 py-2 text-center">
    <p className="text-xs text-secondary mb-0.5">{label}</p>
    <p className="text-sm font-semibold text-white">{value}</p>
  </div>
);

/* ---- Table View ---- */
const PipelineTable: React.FC<{
  pipelines: PipelineStats[];
  onArchiveToggle: (name: string) => void;
  archiving: boolean;
}> = ({ pipelines, onArchiveToggle, archiving }) => {
  const navigate = useNavigate();

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border">
              <th className="text-left py-3 px-4 text-xs text-secondary font-medium uppercase">Nomi</th>
              <th className="text-center py-3 px-4 text-xs text-secondary font-medium uppercase">Jami</th>
              <th className="text-center py-3 px-4 text-xs text-secondary font-medium uppercase">Tahlil</th>
              <th className="text-center py-3 px-4 text-xs text-secondary font-medium uppercase">1-Qo'ng'iroq</th>
              <th className="text-center py-3 px-4 text-xs text-secondary font-medium uppercase">Qayta</th>
              <th className="text-center py-3 px-4 text-xs text-secondary font-medium uppercase">Sotuv</th>
              <th className="text-center py-3 px-4 text-xs text-secondary font-medium uppercase">Ball</th>
              <th className="text-center py-3 px-4 text-xs text-secondary font-medium uppercase">Konversiya</th>
              <th className="text-center py-3 px-4 text-xs text-secondary font-medium uppercase">Holat</th>
              <th className="text-right py-3 px-4 text-xs text-secondary font-medium uppercase"></th>
            </tr>
          </thead>
          <tbody>
            {pipelines.map((p) => {
              const conversion = p.totalCalls > 0
                ? ((p.sotuv / p.totalCalls) * 100).toFixed(1)
                : "0.0";

              return (
                <tr
                  key={p.name}
                  className={`border-b border-border/50 hover:bg-primary/30 transition-colors cursor-pointer ${
                    p.isArchived ? "opacity-50" : ""
                  }`}
                  onClick={() => navigate(`/voronka/${encodeURIComponent(p.name)}`)}
                >
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <GitBranch size={16} className="text-accent shrink-0" />
                      <span className="text-sm text-white font-medium">{p.name}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-center text-sm text-white">{p.totalCalls}</td>
                  <td className="py-3 px-4 text-center text-sm text-secondary">{p.analyzedCalls}</td>
                  <td className="py-3 px-4 text-center text-sm text-secondary">{p.birinchiQongiroq}</td>
                  <td className="py-3 px-4 text-center text-sm text-secondary">{p.qayta}</td>
                  <td className="py-3 px-4 text-center text-sm text-white font-medium">{p.sotuv}</td>
                  <td className="py-3 px-4 text-center">
                    <span className={`text-sm font-bold ${scoreColor(p.avgScore)}`}>
                      {p.avgScore.toFixed(1)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-center text-sm text-white">{conversion}%</td>
                  <td className="py-3 px-4 text-center">
                    <Badge variant={p.isArchived ? "warning" : "success"} size="sm">
                      {p.isArchived ? "Arxiv" : "Faol"}
                    </Badge>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={(e) => { e.stopPropagation(); onArchiveToggle(p.name); }}
                      disabled={archiving}
                      className="px-2 py-1 text-xs text-secondary hover:text-warning transition-colors flex items-center gap-1"
                    >
                      <Archive size={12} />
                      {p.isArchived ? "Faol" : "Arxiv"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* ---- Main Page ---- */
const VoronkalarPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<FilterType>("active");
  const [viewType, setViewType] = useState<ViewType>(() => {
    return (localStorage.getItem("voronka_view") as ViewType) || "card";
  });
  // EDIT-025+028 — top-level tab navigation
  const [topTab, setTopTab] = useState<TopTab>(() => {
    return (localStorage.getItem("voronka_top_tab") as TopTab) || "all";
  });

  const setTopTabSafe = (t: TopTab) => {
    setTopTab(t);
    localStorage.setItem("voronka_top_tab", t);
  };

  const setView = (v: ViewType) => {
    setViewType(v);
    localStorage.setItem("voronka_view", v);
  };

  // Sana / Manager / Manba filterlari
  const [period, setPeriod] = useState<PeriodKey>("month");
  const [selectedManager, setSelectedManager] = useState<string>("all");
  const [selectedSources, setSelectedSources] = useState<string[]>([]);
  const [selectedPipelines, setSelectedPipelines] = useState<string[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterTab, setFilterTab] = useState<"manager" | "source" | "pipeline">("manager");
  const filterRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!filterOpen) return;
    const handler = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [filterOpen]);

  const { data: managers } = useQuery({
    queryKey: ["managers"],
    queryFn: managersService.getAll,
  });
  const { data: sources } = useQuery({
    queryKey: ["sales-sources"],
    queryFn: () => salesService.getSources(),
    staleTime: 5 * 60 * 1000,
  });

  const apiPeriod = period === "all" ? undefined : period;
  const filtersForApi = {
    ...(apiPeriod ? { period: apiPeriod } : {}),
    ...(selectedManager !== "all" ? { managerId: selectedManager } : {}),
    ...(selectedSources.length > 0
      ? { sourceIds: selectedSources.join(",") }
      : {}),
  };

  const { data: pipelines, isLoading, error } = useQuery<PipelineStats[]>({
    queryKey: ["voronkalar", true, filtersForApi],
    queryFn: () => voronkaService.getAll(true, filtersForApi),
  });

  const totalActiveFilters =
    (selectedManager !== "all" ? 1 : 0) +
    selectedSources.length +
    selectedPipelines.length;

  const toggleSource = (id: string) =>
    setSelectedSources((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  const togglePipeline = (name: string) =>
    setSelectedPipelines((prev) =>
      prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name],
    );

  const clearFilters = () => {
    setSelectedManager("all");
    setSelectedSources([]);
    setSelectedPipelines([]);
  };

  // EDIT-026 — joriy filter holatini Preset criteria formatiga
  const currentCriteria = {
    managerIds: selectedManager !== "all" ? [selectedManager] : [],
    sourceIds: selectedSources,
    pipelineNames: selectedPipelines,
    period: period === "all" ? undefined : period,
  };

  const applyPreset = (criteria: Record<string, unknown>) => {
    const c = criteria as {
      managerIds?: string[];
      sourceIds?: string[];
      pipelineNames?: string[];
      period?: PeriodKey;
    };
    setSelectedManager(c.managerIds?.[0] || "all");
    setSelectedSources(c.sourceIds || []);
    setSelectedPipelines(c.pipelineNames || []);
    if (c.period) setPeriod(c.period);
  };

  const syncMutation = useMutation({
    mutationFn: () => audioService.syncAmoCrm(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["voronkalar"] });
      toast.success("AmoCRM sinhronlashtirildi");
    },
    onError: (err: any) => {
      if (err?.response?.status === 409) {
        toast("Sinhronlash allaqachon ishlayapti");
      } else {
        toast.error("Sinhronlashda xatolik");
      }
    },
  });

  const archiveMutation = useMutation({
    mutationFn: voronkaService.toggleArchive,
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["voronkalar"] });
      toast.success(result.isArchived ? "Voronka arxivlandi" : "Voronka faollashtirildi");
    },
    onError: () => toast.error("Xatolik yuz berdi"),
  });

  const filterButtons: { key: FilterType; label: string }[] = [
    { key: "all", label: "Barchasi" },
    { key: "active", label: "Faol" },
    { key: "archived", label: "Arxivlangan" },
  ];

  const filteredPipelines = pipelines?.filter((p) => {
    if (filter === "active" && p.isArchived) return false;
    if (filter === "archived" && !p.isArchived) return false;
    // EDIT-026 — Sotuvchi boshqa potoklarda ham ishlasin (Pipeline filter)
    if (selectedPipelines.length > 0 && !selectedPipelines.includes(p.name))
      return false;
    return true;
  });

  const periodButtons: { key: PeriodKey; label: string }[] = [
    { key: "today", label: "Bugun" },
    { key: "week", label: "Bu hafta" },
    { key: "month", label: "Bu oy" },
    { key: "all", label: "Barcha vaqt" },
  ];

  // EDIT-025+028 — top-level tablar
  const topTabs: Array<{ key: TopTab; label: string; icon: React.ReactNode }> = [
    { key: "all", label: "Umumiy", icon: <GitBranch size={14} /> },
    { key: "source", label: "Manba bo'yicha", icon: <PieChart size={14} /> },
    { key: "followup", label: "Followup tasklari", icon: <ClipboardList size={14} /> },
  ];

  // Top tabs (har holatda ko'rinadi — yuklash/xatolik vaqtida ham)
  const renderTopTabs = () => (
    <div className="flex items-center gap-2 flex-wrap">
      {topTabs.map((t) => (
        <button
          key={t.key}
          onClick={() => setTopTabSafe(t.key)}
          className={`px-4 py-2 text-sm font-medium rounded-xl transition-colors flex items-center gap-1.5 ${
            topTab === t.key
              ? "bg-accent/10 text-accent border border-accent/20"
              : "bg-card border border-border text-secondary hover:text-white"
          }`}
        >
          {t.icon}
          {t.label}
        </button>
      ))}
    </div>
  );

  // EDIT-025 — Manba bo'yicha tab
  if (topTab === "source") {
    return (
      <div className="space-y-6 overflow-hidden pb-8">
        {renderTopTabs()}
        <VoronkaSourceTab
          period={period === "all" ? undefined : period}
          managerId={selectedManager === "all" ? undefined : selectedManager}
        />
      </div>
    );
  }

  // EDIT-028 — Followup tasklari tab
  if (topTab === "followup") {
    return (
      <div className="space-y-6 overflow-hidden pb-8">
        {renderTopTabs()}
        <VoronkaFollowupTab
          managerId={selectedManager === "all" ? undefined : selectedManager}
        />
      </div>
    );
  }

  // === Umumiy tab ==========================================================
  if (isLoading) {
    return (
      <div className="space-y-6">
        {renderTopTabs()}
        <SkeletonCardGrid count={6} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        {renderTopTabs()}
        <div className="flex items-center justify-center h-[40vh]">
          <div className="text-center">
            <p className="text-red-400 text-lg mb-2">Xatolik yuz berdi</p>
            <p className="text-secondary text-sm">Ma'lumotlarni yuklab bo'lmadi</p>
          </div>
        </div>
      </div>
    );
  }

  if (!pipelines || pipelines.length === 0) {
    return (
      <div className="space-y-6">
        {renderTopTabs()}
        <div className="flex items-center justify-center h-[40vh]">
          <div className="text-center">
            <GitBranch size={48} className="text-secondary mx-auto mb-4" />
            <p className="text-white text-lg mb-2">Voronkalar topilmadi</p>
            <p className="text-secondary text-sm">Hozircha hech qanday pipeline mavjud emas</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 overflow-hidden pb-8">
      {renderTopTabs()}
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        {/* Left: Filter tabs */}
        <div className="flex items-center gap-2 flex-wrap">
          {filterButtons.map((fb) => (
            <button
              key={fb.key}
              onClick={() => setFilter(fb.key)}
              className={`px-4 py-2 text-sm font-medium rounded-xl transition-colors ${
                filter === fb.key
                  ? "bg-accent/10 text-accent border border-accent/20"
                  : "bg-card border border-border text-secondary hover:text-white"
              }`}
            >
              {fb.label}
            </button>
          ))}
          <span className="text-xs text-secondary ml-2">
            {filteredPipelines?.length || 0} ta
          </span>
        </div>

        {/* Right: Period + Filter + View toggle + Sync */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Period */}
          <div className="flex bg-card border border-border rounded-xl p-0.5">
            {periodButtons.map((pb) => (
              <button
                key={pb.key}
                onClick={() => setPeriod(pb.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                  period === pb.key
                    ? "bg-accent/10 text-accent"
                    : "text-secondary hover:text-white"
                }`}
              >
                {pb.label}
              </button>
            ))}
          </div>

          {/* Filter popover */}
          <div className="relative" ref={filterRef}>
            <button
              onClick={() => setFilterOpen((v) => !v)}
              className={`px-3 py-2 text-sm font-medium rounded-xl border transition-colors flex items-center gap-1.5 ${
                totalActiveFilters > 0
                  ? "bg-accent/10 text-accent border-accent/30"
                  : "bg-card border-border text-secondary hover:text-white"
              }`}
            >
              <FilterIcon size={14} />
              Filter
              {totalActiveFilters > 0 && (
                <span className="ml-1 px-1.5 py-0.5 text-[10px] rounded-full bg-accent text-white font-bold">
                  {totalActiveFilters}
                </span>
              )}
            </button>
            {filterOpen && (
              <div
                className="absolute right-0 top-full mt-2 w-80 bg-card border border-border rounded-xl shadow-lg z-30 overflow-hidden"
              >
                {/* Tabs */}
                <div className="flex border-b border-border">
                  {[
                    { key: "manager" as const, label: "Menejer" },
                    { key: "source" as const, label: "Manba" },
                    { key: "pipeline" as const, label: "Potok" },
                  ].map((t) => (
                    <button
                      key={t.key}
                      onClick={() => setFilterTab(t.key)}
                      className={`flex-1 px-3 py-2 text-xs font-semibold transition-colors ${
                        filterTab === t.key
                          ? "text-accent border-b-2 border-accent"
                          : "text-secondary hover:text-white"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* Body */}
                <div className="max-h-[320px] overflow-y-auto p-2">
                  {filterTab === "manager" && (
                    <div className="space-y-1">
                      <button
                        onClick={() => setSelectedManager("all")}
                        className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                          selectedManager === "all"
                            ? "bg-accent/10 text-accent"
                            : "text-secondary hover:bg-primary/30 hover:text-white"
                        }`}
                      >
                        Barchasi
                      </button>
                      {managers?.map((m) => (
                        <button
                          key={m.id}
                          onClick={() => setSelectedManager(m.id)}
                          className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                            selectedManager === m.id
                              ? "bg-accent/10 text-accent"
                              : "text-secondary hover:bg-primary/30 hover:text-white"
                          }`}
                        >
                          {m.name}
                        </button>
                      ))}
                    </div>
                  )}
                  {filterTab === "source" && (
                    <div className="space-y-1">
                      {sources && sources.length > 0 ? (
                        sources.map((s) => (
                          <label
                            key={s.id}
                            className="flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer hover:bg-primary/30"
                          >
                            <input
                              type="checkbox"
                              checked={selectedSources.includes(s.id)}
                              onChange={() => toggleSource(s.id)}
                              className="accent-accent"
                            />
                            <span className="text-sm text-white truncate">
                              {s.name}
                            </span>
                          </label>
                        ))
                      ) : (
                        <p className="text-xs text-secondary px-3 py-4 text-center">
                          Manbalar topilmadi
                        </p>
                      )}
                    </div>
                  )}
                  {filterTab === "pipeline" && (
                    <div className="space-y-1">
                      {pipelines && pipelines.length > 0 ? (
                        pipelines.map((p) => (
                          <label
                            key={p.name}
                            className="flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer hover:bg-primary/30"
                          >
                            <input
                              type="checkbox"
                              checked={selectedPipelines.includes(p.name)}
                              onChange={() => togglePipeline(p.name)}
                              className="accent-accent"
                            />
                            <span className="text-sm text-white truncate">
                              {p.name}
                            </span>
                          </label>
                        ))
                      ) : (
                        <p className="text-xs text-secondary px-3 py-4 text-center">
                          Potoklar topilmadi
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Footer */}
                {totalActiveFilters > 0 && (
                  <div className="border-t border-border p-2">
                    <button
                      onClick={clearFilters}
                      className="w-full px-3 py-1.5 text-xs font-medium text-red-400 hover:bg-red-500/10 rounded-lg transition-colors flex items-center justify-center gap-1"
                    >
                      <X size={12} />
                      Tozalash
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
          {/* EDIT-026 — Filter preset (potok kombinatsiyalarni saqlash) */}
          <FilterPresetDropdown
            pageContext="voronka"
            currentCriteria={currentCriteria}
            onApply={applyPreset}
            hasFiltersApplied={totalActiveFilters > 0}
          />

          <div className="flex bg-card border border-border rounded-lg p-0.5">
            <button
              onClick={() => setView("card")}
              className={`p-1.5 rounded-md transition-colors ${
                viewType === "card" ? "bg-accent/10 text-accent" : "text-secondary hover:text-white"
              }`}
              title="Kartalar"
            >
              <LayoutGrid size={16} />
            </button>
            <button
              onClick={() => setView("table")}
              className={`p-1.5 rounded-md transition-colors ${
                viewType === "table" ? "bg-accent/10 text-accent" : "text-secondary hover:text-white"
              }`}
              title="Jadval"
            >
              <List size={16} />
            </button>
          </div>

          <button
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
            className="px-4 py-2 text-sm font-medium rounded-xl bg-accent hover:bg-accent/80 transition-colors flex items-center gap-2 disabled:opacity-50"
            style={{ color: "#ffffff" }}
          >
            <RefreshCw size={14} className={syncMutation.isPending ? "animate-spin" : ""} />
            Sinhronlash
          </button>
        </div>
      </div>

      {/* Content */}
      {viewType === "card" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPipelines?.map((pipeline) => (
            <PipelineCard
              key={pipeline.name}
              pipeline={pipeline}
              onArchiveToggle={(name) => archiveMutation.mutate(name)}
              archiving={archiveMutation.isPending}
            />
          ))}
          {(!filteredPipelines || filteredPipelines.length === 0) && (
            <div className="col-span-full py-12 text-center text-secondary">
              {filter === "archived"
                ? "Arxivlangan voronkalar yo'q"
                : filter === "active"
                ? "Faol voronkalar yo'q"
                : "Voronkalar topilmadi"}
            </div>
          )}
        </div>
      ) : (
        <>
          {filteredPipelines && filteredPipelines.length > 0 ? (
            <PipelineTable
              pipelines={filteredPipelines}
              onArchiveToggle={(name) => archiveMutation.mutate(name)}
              archiving={archiveMutation.isPending}
            />
          ) : (
            <div className="py-12 text-center text-secondary">
              {filter === "archived"
                ? "Arxivlangan voronkalar yo'q"
                : filter === "active"
                ? "Faol voronkalar yo'q"
                : "Voronkalar topilmadi"}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default VoronkalarPage;
