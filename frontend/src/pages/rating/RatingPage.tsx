import React, { useState, useEffect, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { Tv, X, Calendar as CalendarIcon, Search } from "lucide-react";
import { DayPicker, DateRange } from "react-day-picker";
import { uz } from "date-fns/locale";
import "react-day-picker/style.css";
import Card from "../../components/ui/Card";
import Badge from "../../components/ui/Badge";
import Skeleton from "../../components/ui/Skeleton";
import { ratingService } from "../../services/rating.service";
import { useAuth } from "../../store/authStore";

const scoreVariant = (score: number): "success" | "warning" | "danger" => {
  if (score >= 80) return "success";
  if (score >= 60) return "warning";
  return "danger";
};


const formatMoney = (n: number): string => {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)} mlrd`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)} mln`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)} ming`;
  return String(Math.round(n));
};

// ─── Sotuv tab komponenti ───────────────────────────────────────────
interface InlinePlanProps {
  managerId: string;
  value: number;
  type: "daily" | "weekly" | "monthly";
  mode: "count" | "amount";
}

const InlinePlan: React.FC<InlinePlanProps> = ({ managerId, value, type, mode }) => {
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState(String(value));
  const qc = useQueryClient();

  const mutation = useMutation({
    mutationFn: (target: number) =>
      ratingService.setManagerSalesPlan(managerId, type, target),
    onSuccess: () => {
      toast.success("Plan saqlandi");
      qc.invalidateQueries({ queryKey: ["sales-leaderboard"] });
      setEditing(false);
    },
    onError: () => toast.error("Saqlashda xatolik"),
  });

  React.useEffect(() => {
    setInput(String(value));
  }, [value]);

  const save = () => {
    const n = Number(input);
    if (!Number.isFinite(n) || n < 0) {
      toast.error("Noto'g'ri qiymat");
      return;
    }
    mutation.mutate(n);
  };

  if (editing) {
    return (
      <div className="flex items-center gap-1 justify-center">
        <input
          type="number"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
            if (e.key === "Escape") {
              setInput(String(value));
              setEditing(false);
            }
          }}
          autoFocus
          className="w-24 px-2 py-1 border rounded text-sm text-center"
          style={{
            backgroundColor: "var(--color-card-bg)",
            borderColor: "var(--color-border)",
            color: "var(--text-primary)",
          }}
        />
        <button
          onClick={save}
          disabled={mutation.isPending}
          className="text-green-500 text-sm font-bold px-1"
        >
          ✓
        </button>
        <button
          onClick={() => {
            setInput(String(value));
            setEditing(false);
          }}
          className="text-red-500 text-sm font-bold px-1"
        >
          ✕
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={() => setEditing(true)}
      className="px-2 py-1 rounded hover:bg-primary/50 transition-colors text-sm font-medium"
      style={{ color: "var(--text-primary)" }}
      title="Bosib o'zgartiring"
    >
      {value > 0
        ? mode === "amount"
          ? formatMoney(value)
          : value.toLocaleString("ru-RU")
        : "—"}
    </button>
  );
};

type SalesFilter = "today" | "week" | "month" | "custom";

const SalesLeaderboardTable: React.FC = () => {
  const [period, setPeriod] = useState<SalesFilter>("month");
  const [range, setRange] = useState<DateRange | undefined>(undefined);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [tvMode, setTvMode] = useState(false);
  const [search, setSearch] = useState("");
  const [celebration, setCelebration] = useState<{ videoPath: string } | null>(null);
  const qc = useQueryClient();
  const popoverRef = React.useRef<HTMLDivElement | null>(null);

  const { user, managerUser } = useAuth();
  const companyId = user?.id ?? (managerUser as any)?.companyId;
  const handleSale = useCallback((e: { videoUrl: string }) => {
    setCelebration({ videoPath: e.videoUrl });
  }, []);
  // WS endi MainLayout'da global ishlaydi
  void handleSale;
  void companyId;

  useEffect(() => {
    if (!calendarOpen) return;
    const handler = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setCalendarOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [calendarOpen]);

  const dateFrom =
    period === "custom" && range?.from ? toLocalDateStr(range.from) : "";
  const dateTo =
    period === "custom" && range?.to ? toLocalDateStr(range.to) : "";

  const formatRangeLabel = (): string => {
    if (!range?.from) return "Sana tanlang";
    if (!range.to) return formatUzDate(range.from);
    return `${formatUzDate(range.from)} — ${formatUzDate(range.to)}`;
  };

  const { data, isLoading } = useQuery({
    queryKey: ["sales-leaderboard", period, dateFrom, dateTo],
    queryFn: () => ratingService.getSalesLeaderboard(period, dateFrom, dateTo),
    refetchInterval: tvMode ? 30000 : false, // TV mode'da har 30s yangilanadi
    enabled: period !== "custom" || !!(range?.from),
  });

  // ESC bilan TV mode'dan chiqish + browser fullscreen toggle
  useEffect(() => {
    if (!tvMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTvMode(false);
    };
    document.addEventListener("keydown", onKey);
    // Tanani scroll qila olmasin
    document.body.style.overflow = "hidden";
    // Browser fullscreen (ixtiyoriy — balki ruxsat bermaydi)
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, [tvMode]);

  const modeMutation = useMutation({
    mutationFn: (mode: "count" | "amount") => ratingService.setSalesPlanMode(mode),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sales-leaderboard"] });
      toast.success("Rejim o'zgartirildi");
    },
  });

  const mode = data?.mode || "count";
  const planType = data?.planType || "monthly";

  const filteredRows = (data?.rows || []).filter((r) =>
    search.trim() === "" ? true : r.managerName.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <Card className="overflow-hidden w-full md:max-w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-semibold">Sotuv reytingi</h2>
          <p className="text-sm text-secondary">
            Menejerlar bo'yicha plan vs fakt. Planni jadvalda bosib tahrirlang.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Search */}
          <div className="relative">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: "var(--text-secondary)" }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Menejer..."
              className="h-10 pl-9 pr-3 rounded-lg border text-sm focus:outline-none focus:ring-1 focus:ring-accent"
              style={{
                backgroundColor: "var(--color-card-bg)",
                borderColor: "var(--color-border)",
                color: "var(--text-primary)",
                width: 160,
              }}
            />
          </div>
          {/* Plan rejimi toggle — select bilan bir xil balandlik (h-10) */}
          <div
            className="inline-flex items-center h-10 p-1 rounded-lg border text-sm"
            style={{
              borderColor: "var(--color-border)",
              backgroundColor: "var(--color-card-bg)",
            }}
          >
            {(["count", "amount"] as const).map((m) => {
              const active = mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => !active && modeMutation.mutate(m)}
                  disabled={modeMutation.isPending}
                  className="h-full px-3 rounded-md font-medium transition-colors disabled:opacity-100"
                  style={{
                    backgroundColor: active ? "#22c55e" : "transparent",
                    color: active ? "#ffffff" : "var(--text-secondary)",
                  }}
                >
                  {m === "count" ? "Soni" : "Summa"}
                </button>
              );
            })}
          </div>

          {/* Davr filter — pills + calendar (sales style) */}
          <div
            className="inline-flex items-center h-10 gap-1 p-1 rounded-xl border"
            style={{
              borderColor: "var(--color-border)",
              backgroundColor: "var(--color-card-bg)",
            }}
          >
            {([
              { key: "month" as SalesFilter, label: "Bu oy" },
              { key: "week" as SalesFilter, label: "Bu hafta" },
              { key: "today" as SalesFilter, label: "Bugun" },
            ]).map((btn) => {
              const active = period === btn.key;
              return (
                <button
                  key={btn.key}
                  onClick={() => {
                    setPeriod(btn.key);
                    setRange(undefined);
                  }}
                  className="h-full px-3 rounded-lg text-sm font-medium transition-all"
                  style={{
                    backgroundColor: active ? "#22c55e" : "transparent",
                    color: active ? "#ffffff" : "var(--text-secondary)",
                  }}
                >
                  {btn.label}
                </button>
              );
            })}
            <div
              className="w-px self-stretch mx-1"
              style={{ backgroundColor: "var(--color-border)" }}
            />
            <div className="relative" ref={popoverRef}>
              <button
                onClick={() => setCalendarOpen((v) => !v)}
                className="h-full flex items-center gap-1.5 px-3 rounded-lg text-sm font-medium transition-all"
                style={{
                  backgroundColor: period === "custom" ? "#22c55e" : "transparent",
                  color: period === "custom" ? "#ffffff" : "var(--text-secondary)",
                }}
                title="Sana oraliq tanlash"
              >
                <CalendarIcon size={15} />
                {period === "custom" && range?.from && (
                  <span className="hidden sm:inline">{formatRangeLabel()}</span>
                )}
              </button>
              {calendarOpen && (
                <div
                  className="absolute right-0 top-full mt-2 z-50 rounded-2xl shadow-2xl border overflow-hidden"
                  style={{
                    backgroundColor: "var(--color-card-bg)",
                    borderColor: "var(--color-border)",
                    minWidth: 320,
                  }}
                >
                  <div
                    className="flex items-center justify-between px-4 py-3 border-b"
                    style={{ borderColor: "var(--color-border)" }}
                  >
                    <span
                      className="text-sm font-semibold"
                      style={{ color: "var(--text-primary)" }}
                    >
                      Sana oralig'i
                    </span>
                    <button
                      onClick={() => setCalendarOpen(false)}
                      className="p-1 rounded hover:opacity-70"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="p-3">
                    <DayPicker
                      mode="range"
                      selected={range}
                      onSelect={setRange}
                      locale={uz}
                      weekStartsOn={1}
                      numberOfMonths={1}
                      className="sales-daypicker"
                    />
                  </div>
                  <div
                    className="flex items-center justify-between gap-2 px-4 py-3 border-t"
                    style={{ borderColor: "var(--color-border)" }}
                  >
                    <button
                      onClick={() => {
                        setRange(undefined);
                        setPeriod("month");
                        setCalendarOpen(false);
                      }}
                      className="text-xs font-medium"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Tozalash
                    </button>
                    <button
                      onClick={() => {
                        if (range?.from) {
                          if (!range.to) setRange({ from: range.from, to: range.from });
                          setPeriod("custom");
                          setCalendarOpen(false);
                        }
                      }}
                      disabled={!range?.from}
                      className="px-4 py-1.5 rounded-lg text-sm font-semibold transition-all disabled:opacity-40"
                      style={{ backgroundColor: "#22c55e", color: "#ffffff" }}
                    >
                      Qo'llash
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* TV mode tugmasi */}
          <button
            onClick={() => setTvMode(true)}
            className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg border text-sm font-medium transition-colors hover:bg-accent/5"
            style={{
              borderColor: "var(--color-border)",
              backgroundColor: "var(--color-card-bg)",
              color: "var(--text-primary)",
            }}
            title="TV rejim — to'liq ekran"
          >
            <Tv size={16} />
            TV rejim
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center gap-4 px-4 py-3 border-b"
              style={{ borderColor: "var(--color-border)", opacity: 1 - i * 0.1 }}
            >
              <Skeleton className="h-4 w-8" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-6 w-16" rounded="full" />
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-4 w-12" />
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 px-4 text-sm text-secondary font-medium w-12">#</th>
                <th className="text-left py-3 px-4 text-sm text-secondary font-medium">
                  Menejer
                </th>
                <th className="text-center py-3 px-4 text-sm text-secondary font-medium">
                  Plan
                </th>
                <th className="text-center py-3 px-4 text-sm text-secondary font-medium">
                  Fakt
                </th>
                <th className="text-center py-3 px-4 text-sm text-secondary font-medium">
                  {mode === "count" ? "Summa" : "Sotuv soni"}
                </th>
                <th className="text-center py-3 px-4 text-sm text-secondary font-medium">
                  Konversiya
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((r, i) => (
                <tr
                  key={r.managerId}
                  className="border-b border-border/50 hover:bg-primary/50"
                >
                  <td className="py-3 px-4">
                    <span className="text-lg">
                      {i === 0 && "🥇"}
                      {i === 1 && "🥈"}
                      {i === 2 && "🥉"}
                      {i > 2 && (
                        <span className="text-secondary text-sm">{i + 1}</span>
                      )}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      {r.photoUrl ? (
                        <img
                          src={r.photoUrl}
                          alt={r.managerName}
                          className="w-8 h-8 rounded-full object-cover"
                        />
                      ) : (
                        <div
                          className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold"
                          style={{
                            backgroundColor: "#3b5ef522",
                            color: "#3b5ef5",
                          }}
                        >
                          {r.managerName.charAt(0)}
                        </div>
                      )}
                      <div>
                        <div className="font-medium">{r.managerName}</div>
                        {r.role && (
                          <div className="text-[11px] text-secondary">{r.role}</div>
                        )}
                      </div>
                    </div>
                  </td>

                  {/* Plan — inline edit */}
                  <td className="py-3 px-4 text-center">
                    <InlinePlan
                      managerId={r.managerId}
                      value={r.plan}
                      type={planType}
                      mode={mode}
                    />
                  </td>

                  {/* Fakt */}
                  <td className="py-3 px-4 text-center">
                    <div className="flex flex-col items-center">
                      <span className="font-bold" style={{ color: "var(--text-primary)" }}>
                        {mode === "amount"
                          ? formatMoney(r.fakt)
                          : r.fakt.toLocaleString("ru-RU")}
                      </span>
                      {r.plan > 0 && (
                        <Badge variant={scoreVariant(r.percent)} size="sm">
                          {r.percent}%
                        </Badge>
                      )}
                    </div>
                  </td>

                  {/* Count rejimda: Summa; Amount rejimda: Sotuv soni */}
                  {mode === "count" ? (
                    <td
                      className="py-3 px-4 text-center font-medium"
                      style={{ color: "#22c55e" }}
                    >
                      {r.revenue > 0 ? formatMoney(r.revenue) : "—"}
                    </td>
                  ) : (
                    <td
                      className="py-3 px-4 text-center font-medium"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {r.salesCount > 0
                        ? r.salesCount.toLocaleString("ru-RU")
                        : "—"}
                    </td>
                  )}

                  <td className="py-3 px-4 text-center">
                    <span className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                      {r.conversion}%
                    </span>
                  </td>
                </tr>
              ))}
              {filteredRows.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="py-12 text-center text-secondary"
                  >
                    Menejerlar topilmadi
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ─── TV rejim overlay — saytning joriy mode'iga moslashadi ── */}
      {tvMode && (
        <div
          className="fixed inset-0 z-[100] flex flex-col"
          style={{ backgroundColor: "var(--color-primary-bg)" }}
        >
          {/* Header */}
          <div
            className="flex items-center justify-between px-8 py-5 border-b flex-wrap gap-4"
            style={{ borderColor: "var(--color-border)" }}
          >
            <div>
              <h1
                className="text-3xl font-black"
                style={{ color: "var(--text-primary)" }}
              >
                Sotuv reytingi
              </h1>
              <p className="text-sm mt-1 text-secondary">
                Har 30 sekundda yangilanadi
              </p>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              {/* Soni / Summa toggle */}
              <div
                className="inline-flex items-center h-10 p-1 rounded-xl border text-sm"
                style={{
                  borderColor: "var(--color-border)",
                  backgroundColor: "var(--color-card-bg)",
                }}
              >
                {(["count", "amount"] as const).map((mm) => {
                  const active = mode === mm;
                  return (
                    <button
                      key={mm}
                      type="button"
                      onClick={() => !active && modeMutation.mutate(mm)}
                      disabled={modeMutation.isPending}
                      className="h-full px-3 rounded-lg font-medium transition-colors disabled:opacity-100"
                      style={{
                        backgroundColor: active ? "#22c55e" : "transparent",
                        color: active ? "#ffffff" : "var(--text-secondary)",
                      }}
                    >
                      {mm === "count" ? "Soni" : "Summa"}
                    </button>
                  );
                })}
              </div>

              {/* Period pills + calendar */}
              <div
                className="inline-flex items-center h-10 gap-1 p-1 rounded-xl border"
                style={{
                  borderColor: "var(--color-border)",
                  backgroundColor: "var(--color-card-bg)",
                }}
              >
                {([
                  { key: "month" as SalesFilter, label: "Bu oy" },
                  { key: "week" as SalesFilter, label: "Bu hafta" },
                  { key: "today" as SalesFilter, label: "Bugun" },
                ]).map((btn) => {
                  const active = period === btn.key;
                  return (
                    <button
                      key={btn.key}
                      onClick={() => {
                        setPeriod(btn.key);
                        setRange(undefined);
                      }}
                      className="h-full px-3 rounded-lg text-sm font-medium transition-all"
                      style={{
                        backgroundColor: active ? "#22c55e" : "transparent",
                        color: active ? "#ffffff" : "var(--text-secondary)",
                      }}
                    >
                      {btn.label}
                    </button>
                  );
                })}
                <div
                  className="w-px self-stretch mx-1"
                  style={{ backgroundColor: "var(--color-border)" }}
                />
                <div className="relative" ref={popoverRef}>
                  <button
                    onClick={() => setCalendarOpen((v) => !v)}
                    className="h-full flex items-center gap-1.5 px-3 rounded-lg text-sm font-medium transition-all"
                    style={{
                      backgroundColor: period === "custom" ? "#22c55e" : "transparent",
                      color: period === "custom" ? "#ffffff" : "var(--text-secondary)",
                    }}
                    title="Sana oraliq tanlash"
                  >
                    <CalendarIcon size={15} />
                    {period === "custom" && range?.from && (
                      <span className="hidden md:inline">{formatRangeLabel()}</span>
                    )}
                  </button>
                  {calendarOpen && (
                    <div
                      className="absolute right-0 top-full mt-2 z-[110] rounded-2xl shadow-2xl border overflow-hidden"
                      style={{
                        backgroundColor: "var(--color-card-bg)",
                        borderColor: "var(--color-border)",
                        minWidth: 320,
                      }}
                    >
                      <div
                        className="flex items-center justify-between px-4 py-3 border-b"
                        style={{ borderColor: "var(--color-border)" }}
                      >
                        <span
                          className="text-sm font-semibold"
                          style={{ color: "var(--text-primary)" }}
                        >
                          Sana oralig'i
                        </span>
                        <button
                          onClick={() => setCalendarOpen(false)}
                          className="p-1 rounded hover:opacity-70"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          <X size={16} />
                        </button>
                      </div>
                      <div className="p-3">
                        <DayPicker
                          mode="range"
                          selected={range}
                          onSelect={setRange}
                          locale={uz}
                          weekStartsOn={1}
                          numberOfMonths={1}
                          className="sales-daypicker"
                        />
                      </div>
                      <div
                        className="flex items-center justify-between gap-2 px-4 py-3 border-t"
                        style={{ borderColor: "var(--color-border)" }}
                      >
                        <button
                          onClick={() => {
                            setRange(undefined);
                            setPeriod("month");
                            setCalendarOpen(false);
                          }}
                          className="text-xs font-medium"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          Tozalash
                        </button>
                        <button
                          onClick={() => {
                            if (range?.from) {
                              if (!range.to) setRange({ from: range.from, to: range.from });
                              setPeriod("custom");
                              setCalendarOpen(false);
                            }
                          }}
                          disabled={!range?.from}
                          className="px-4 py-1.5 rounded-lg text-sm font-semibold transition-all disabled:opacity-40"
                          style={{ backgroundColor: "#22c55e", color: "#ffffff" }}
                        >
                          Qo'llash
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Chiqish */}
              <button
                onClick={() => setTvMode(false)}
                className="flex items-center gap-2 px-4 h-10 rounded-lg text-sm font-medium transition-colors border"
                style={{
                  backgroundColor: "var(--color-card-bg)",
                  borderColor: "var(--color-border)",
                  color: "var(--text-primary)",
                }}
                title="Chiqish (ESC)"
              >
                <X size={16} />
                Chiqish
              </button>
            </div>
          </div>

          {/* Jadval */}
          <div className="flex-1 overflow-auto px-8 py-4">
            <table className="w-full">
              <thead>
                <tr
                  className="text-left text-secondary"
                  style={{
                    borderBottom: "2px solid var(--color-border)",
                  }}
                >
                  <th className="py-4 px-4 text-base font-bold uppercase tracking-wider w-20">
                    #
                  </th>
                  <th className="py-4 px-4 text-base font-bold uppercase tracking-wider">
                    Menejer
                  </th>
                  <th className="py-4 px-4 text-base font-bold uppercase tracking-wider text-center">
                    Plan
                  </th>
                  <th className="py-4 px-4 text-base font-bold uppercase tracking-wider text-center">
                    Fakt
                  </th>
                  <th className="py-4 px-4 text-base font-bold uppercase tracking-wider text-center">
                    {mode === "count" ? "Summa" : "Sotuv soni"}
                  </th>
                  <th className="py-4 px-4 text-base font-bold uppercase tracking-wider text-center">
                    Konv
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((r, i) => (
                  <tr
                    key={r.managerId}
                    style={{
                      borderBottom: "1px solid var(--color-border)",
                      backgroundColor:
                        i === 0
                          ? "rgba(250,204,21,0.10)"
                          : i === 1
                          ? "rgba(156,163,175,0.08)"
                          : i === 2
                          ? "rgba(217,119,87,0.08)"
                          : "transparent",
                    }}
                  >
                    <td className="py-4 px-4">
                      <span className="text-4xl">
                        {i === 0 && "🥇"}
                        {i === 1 && "🥈"}
                        {i === 2 && "🥉"}
                        {i > 2 && (
                          <span className="text-2xl font-black text-secondary">
                            {i + 1}
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="py-4 px-4">
                      <div className="flex items-center gap-4">
                        {r.photoUrl ? (
                          <img
                            src={r.photoUrl}
                            alt={r.managerName}
                            className="w-14 h-14 rounded-full object-cover border-2"
                            style={{ borderColor: "var(--color-border)" }}
                          />
                        ) : (
                          <div
                            className="w-14 h-14 rounded-full flex items-center justify-center text-xl font-black border-2"
                            style={{
                              backgroundColor: "rgba(59,94,245,0.15)",
                              color: "#3b5ef5",
                              borderColor: "var(--color-border)",
                            }}
                          >
                            {r.managerName.charAt(0)}
                          </div>
                        )}
                        <div>
                          <div
                            className="text-xl font-bold"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {r.managerName}
                          </div>
                          {r.role && (
                            <div className="text-sm text-secondary">
                              {r.role}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td
                      className="py-4 px-4 text-center text-xl font-semibold text-secondary"
                    >
                      {r.plan > 0
                        ? mode === "amount"
                          ? formatMoney(r.plan)
                          : r.plan.toLocaleString("ru-RU")
                        : "—"}
                    </td>
                    <td className="py-4 px-4 text-center">
                      <div className="flex flex-col items-center gap-1">
                        <span
                          className="text-2xl font-black"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {mode === "amount"
                            ? formatMoney(r.fakt)
                            : r.fakt.toLocaleString("ru-RU")}
                        </span>
                        {r.plan > 0 && (
                          <span
                            className="text-sm font-bold px-2.5 py-0.5 rounded-full"
                            style={{
                              backgroundColor:
                                r.percent >= 100
                                  ? "rgba(34,197,94,0.18)"
                                  : r.percent >= 60
                                  ? "rgba(245,158,11,0.18)"
                                  : "rgba(239,68,68,0.18)",
                              color:
                                r.percent >= 100
                                  ? "#22c55e"
                                  : r.percent >= 60
                                  ? "#f59e0b"
                                  : "#ef4444",
                            }}
                          >
                            {r.percent}%
                          </span>
                        )}
                      </div>
                    </td>
                    <td
                      className="py-4 px-4 text-center text-xl font-bold"
                      style={{
                        color:
                          mode === "count" ? "#22c55e" : "var(--text-primary)",
                      }}
                    >
                      {mode === "count"
                        ? r.revenue > 0
                          ? formatMoney(r.revenue)
                          : "—"
                        : r.salesCount > 0
                        ? r.salesCount.toLocaleString("ru-RU")
                        : "—"}
                    </td>
                    <td
                      className="py-4 px-4 text-center text-xl font-bold"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {r.conversion}%
                    </td>
                  </tr>
                ))}
                {filteredRows.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-16 text-center text-lg text-secondary"
                    >
                      Menejerlar topilmadi
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CelebrationOverlay endi MainLayout'da global */}
      {void celebration}
    </Card>
  );
};

// ─── Audit tab (eski jadval) ───────────────────────────────────────
type AuditFilter = "today" | "week" | "month" | "custom";

const toLocalDateStr = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const UZ_MONTHS_SHORT = [
  "yan", "fev", "mar", "apr", "may", "iyn",
  "iyl", "avg", "sen", "okt", "noy", "dek",
];
const formatUzDate = (d: Date): string =>
  `${d.getDate()} ${UZ_MONTHS_SHORT[d.getMonth()]}`;

const AuditLeaderboardTable: React.FC = () => {
  const [period, setPeriod] = useState<AuditFilter>("week");
  const [range, setRange] = useState<DateRange | undefined>(undefined);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [tvMode, setTvMode] = useState(false);
  const [search, setSearch] = useState("");
  const popoverRef = React.useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!calendarOpen) return;
    const handler = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setCalendarOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [calendarOpen]);

  const dateFrom =
    period === "custom" && range?.from ? toLocalDateStr(range.from) : "";
  const dateTo =
    period === "custom" && range?.to ? toLocalDateStr(range.to) : "";

  const { data: ratings, isLoading } = useQuery({
    queryKey: ["rating", period, dateFrom, dateTo],
    queryFn: () => ratingService.getRating(period, dateFrom, dateTo),
    refetchInterval: tvMode ? 30000 : false,
    enabled: period !== "custom" || !!(range?.from && range?.to),
  });

  useEffect(() => {
    if (!tvMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTvMode(false);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, [tvMode]);

  const filteredRatings = (ratings || []).filter((r) =>
    search.trim() === "" ? true : r.manager.name.toLowerCase().includes(search.trim().toLowerCase())
  );
  const totalItems = filteredRatings.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / perPage));
  const currentPage = Math.min(page, totalPages);
  const paginatedRatings = filteredRatings.slice(
    (currentPage - 1) * perPage,
    currentPage * perPage
  );
  const fromItem = totalItems === 0 ? 0 : (currentPage - 1) * perPage + 1;
  const toItem = Math.min(currentPage * perPage, totalItems);

  const formatRangeLabel = (): string => {
    if (!range?.from) return "Sana tanlang";
    if (!range.to) return formatUzDate(range.from);
    return `${formatUzDate(range.from)} — ${formatUzDate(range.to)}`;
  };

  return (
    <Card className="overflow-hidden w-full md:max-w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-semibold">Menejerlar reytingi</h2>
          <p className="text-sm text-secondary">
            Gaplashish mezonlari bo'yicha tartiblangan.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
        {/* Search */}
        <div className="relative">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2"
            style={{ color: "var(--text-secondary)" }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Menejer..."
            className="h-10 pl-9 pr-3 rounded-lg border text-sm focus:outline-none focus:ring-1 focus:ring-accent"
            style={{
              backgroundColor: "var(--color-card-bg)",
              borderColor: "var(--color-border)",
              color: "var(--text-primary)",
              width: 160,
            }}
          />
        </div>
        {/* Filter pills: Bu oy / Bu hafta / Bugun + Calendar */}
        <div
          className="inline-flex items-center h-10 gap-1 p-1 rounded-xl border"
          style={{
            borderColor: "var(--color-border)",
            backgroundColor: "var(--color-card-bg)",
          }}
        >
          {([
            { key: "month" as AuditFilter, label: "Bu oy" },
            { key: "week" as AuditFilter, label: "Bu hafta" },
            { key: "today" as AuditFilter, label: "Bugun" },
          ]).map((btn) => {
            const active = period === btn.key;
            return (
              <button
                key={btn.key}
                onClick={() => {
                  setPeriod(btn.key);
                  setRange(undefined);
                  setPage(1);
                }}
                className="h-full px-3 rounded-lg text-sm font-medium transition-all"
                style={{
                  backgroundColor: active ? "#22c55e" : "transparent",
                  color: active ? "#ffffff" : "var(--text-secondary)",
                }}
              >
                {btn.label}
              </button>
            );
          })}

          <div
            className="w-px self-stretch mx-1"
            style={{ backgroundColor: "var(--color-border)" }}
          />

          <div className="relative" ref={popoverRef}>
            <button
              onClick={() => setCalendarOpen((v) => !v)}
              className="h-full flex items-center gap-1.5 px-3 rounded-lg text-sm font-medium transition-all"
              style={{
                backgroundColor: period === "custom" ? "#22c55e" : "transparent",
                color: period === "custom" ? "#ffffff" : "var(--text-secondary)",
              }}
              title="Sana oraliq tanlash"
            >
              <CalendarIcon size={15} />
              {period === "custom" && range?.from && (
                <span className="hidden sm:inline">{formatRangeLabel()}</span>
              )}
            </button>

            {calendarOpen && (
              <div
                className="absolute right-0 top-full mt-2 z-50 rounded-2xl shadow-2xl border overflow-hidden"
                style={{
                  backgroundColor: "var(--color-card-bg)",
                  borderColor: "var(--color-border)",
                  minWidth: 320,
                }}
              >
                <div
                  className="flex items-center justify-between px-4 py-3 border-b"
                  style={{ borderColor: "var(--color-border)" }}
                >
                  <span
                    className="text-sm font-semibold"
                    style={{ color: "var(--text-primary)" }}
                  >
                    Sana oralig'i
                  </span>
                  <button
                    onClick={() => setCalendarOpen(false)}
                    className="p-1 rounded hover:opacity-70"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <X size={16} />
                  </button>
                </div>
                <div className="p-3">
                  <DayPicker
                    mode="range"
                    selected={range}
                    onSelect={setRange}
                    locale={uz}
                    weekStartsOn={1}
                    numberOfMonths={1}
                    className="sales-daypicker"
                  />
                </div>
                <div
                  className="flex items-center justify-between gap-2 px-4 py-3 border-t"
                  style={{ borderColor: "var(--color-border)" }}
                >
                  <button
                    onClick={() => {
                      setRange(undefined);
                      setPeriod("week");
                      setCalendarOpen(false);
                    }}
                    className="text-xs font-medium"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Tozalash
                  </button>
                  <button
                    onClick={() => {
                      if (range?.from) {
                        // Agar faqat "from" tanlangan bo'lsa, to = from (bir kun)
                        if (!range.to) setRange({ from: range.from, to: range.from });
                        setPeriod("custom");
                        setPage(1);
                        setCalendarOpen(false);
                      }
                    }}
                    disabled={!range?.from}
                    className="px-4 py-1.5 rounded-lg text-sm font-semibold transition-all disabled:opacity-40"
                    style={{ backgroundColor: "#22c55e", color: "#ffffff" }}
                  >
                    Qo'llash
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* TV mode tugmasi */}
        <button
          onClick={() => setTvMode(true)}
          className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg border text-sm font-medium transition-colors hover:bg-accent/5"
          style={{
            borderColor: "var(--color-border)",
            backgroundColor: "var(--color-card-bg)",
            color: "var(--text-primary)",
          }}
          title="TV rejim — to'liq ekran"
        >
          <Tv size={16} />
          TV rejim
        </button>
        </div>
      </div>

        {isLoading ? (
          <div className="space-y-4">
            {Array.from({ length: 8 }).map((_, r) => (
              <div
                key={r}
                className="flex items-center gap-4 px-4 py-3 border-b"
                style={{ borderColor: "var(--color-border)", opacity: 1 - r * 0.08 }}
              >
                <Skeleton className="h-4 w-8" />
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="h-6 w-16" rounded="full" />
                <Skeleton className="h-4 w-12" />
                <Skeleton className="h-6 w-16" rounded="full" />
                <Skeleton className="h-4 w-12" />
              </div>
            ))}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-3 px-4 text-sm text-secondary font-medium w-12">
                      #
                    </th>
                    <th className="text-left py-3 px-4 text-sm text-secondary font-medium">
                      Menejer
                    </th>
                    <th className="text-center py-3 px-4 text-sm text-secondary font-medium">
                      Me'zonlar bo'yicha ball
                    </th>
                    <th className="text-center py-3 px-4 text-sm text-secondary font-medium">
                      Sotuvlar
                    </th>
                    <th className="text-center py-3 px-4 text-sm text-secondary font-medium">
                      Umumiy ball
                    </th>
                    <th className="text-center py-3 px-4 text-sm text-secondary font-medium">
                      Qo'ng'iroqlar
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedRatings?.map((r, i) => {
                    const globalIndex = (currentPage - 1) * perPage + i;
                    return (
                      <tr
                        key={r.manager.id}
                        className="border-b border-border/50 hover:bg-primary/50"
                      >
                        <td className="py-3 px-4">
                          <span className="text-lg">
                            {globalIndex === 0 && "🥇"}
                            {globalIndex === 1 && "🥈"}
                            {globalIndex === 2 && "🥉"}
                            {globalIndex > 2 && (
                              <span className="text-secondary text-sm">
                                {globalIndex + 1}
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-medium">{r.manager.name}</td>
                        <td className="py-3 px-4 text-center">
                          <Badge variant={scoreVariant(r.criteriaScore)} size="md">
                            {r.criteriaScore}%
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-center text-secondary">
                          {r.sales}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <Badge variant={scoreVariant(r.overallScore)} size="md">
                            {r.overallScore}%
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-center text-secondary">
                          {r.callsCount}
                        </td>
                      </tr>
                    );
                  })}
                  {(!ratings || ratings.length === 0) && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-secondary">
                        Ma'lumotlar topilmadi
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* ─── TV rejim overlay ─────────────────────────────── */}
            {tvMode && (
              <div
                className="fixed inset-0 z-[100] flex flex-col"
                style={{ backgroundColor: "var(--color-primary-bg)" }}
              >
                {/* Header */}
                <div
                  className="flex items-center justify-between px-8 py-5 border-b flex-wrap gap-4"
                  style={{ borderColor: "var(--color-border)" }}
                >
                  <div>
                    <h1
                      className="text-3xl font-black"
                      style={{ color: "var(--text-primary)" }}
                    >
                      Menejerlar reytingi
                    </h1>
                    <p className="text-sm mt-1 text-secondary">
                      Har 30 sekundda yangilanadi
                    </p>
                  </div>

                  <div className="flex items-center gap-3 flex-wrap">
                    {/* Period pills + calendar */}
                    <div
                      className="inline-flex items-center h-10 gap-1 p-1 rounded-xl border"
                      style={{
                        borderColor: "var(--color-border)",
                        backgroundColor: "var(--color-card-bg)",
                      }}
                    >
                      {([
                        { key: "month" as AuditFilter, label: "Bu oy" },
                        { key: "week" as AuditFilter, label: "Bu hafta" },
                        { key: "today" as AuditFilter, label: "Bugun" },
                      ]).map((btn) => {
                        const active = period === btn.key;
                        return (
                          <button
                            key={btn.key}
                            onClick={() => {
                              setPeriod(btn.key);
                              setRange(undefined);
                              setPage(1);
                            }}
                            className="h-full px-3 rounded-lg text-sm font-medium transition-all"
                            style={{
                              backgroundColor: active ? "#22c55e" : "transparent",
                              color: active ? "#ffffff" : "var(--text-secondary)",
                            }}
                          >
                            {btn.label}
                          </button>
                        );
                      })}
                      <div
                        className="w-px self-stretch mx-1"
                        style={{ backgroundColor: "var(--color-border)" }}
                      />
                      <div className="relative" ref={popoverRef}>
                        <button
                          onClick={() => setCalendarOpen((v) => !v)}
                          className="h-full flex items-center gap-1.5 px-3 rounded-lg text-sm font-medium transition-all"
                          style={{
                            backgroundColor:
                              period === "custom" ? "#22c55e" : "transparent",
                            color:
                              period === "custom" ? "#ffffff" : "var(--text-secondary)",
                          }}
                          title="Sana oraliq tanlash"
                        >
                          <CalendarIcon size={15} />
                          {period === "custom" && range?.from && (
                            <span className="hidden md:inline">{formatRangeLabel()}</span>
                          )}
                        </button>
                        {calendarOpen && (
                          <div
                            className="absolute right-0 top-full mt-2 z-[110] rounded-2xl shadow-2xl border overflow-hidden"
                            style={{
                              backgroundColor: "var(--color-card-bg)",
                              borderColor: "var(--color-border)",
                              minWidth: 320,
                            }}
                          >
                            <div
                              className="flex items-center justify-between px-4 py-3 border-b"
                              style={{ borderColor: "var(--color-border)" }}
                            >
                              <span
                                className="text-sm font-semibold"
                                style={{ color: "var(--text-primary)" }}
                              >
                                Sana oralig'i
                              </span>
                              <button
                                onClick={() => setCalendarOpen(false)}
                                className="p-1 rounded hover:opacity-70"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                <X size={16} />
                              </button>
                            </div>
                            <div className="p-3">
                              <DayPicker
                                mode="range"
                                selected={range}
                                onSelect={setRange}
                                locale={uz}
                                weekStartsOn={1}
                                numberOfMonths={1}
                                className="sales-daypicker"
                              />
                            </div>
                            <div
                              className="flex items-center justify-between gap-2 px-4 py-3 border-t"
                              style={{ borderColor: "var(--color-border)" }}
                            >
                              <button
                                onClick={() => {
                                  setRange(undefined);
                                  setPeriod("week");
                                  setCalendarOpen(false);
                                }}
                                className="text-xs font-medium"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                Tozalash
                              </button>
                              <button
                                onClick={() => {
                                  if (range?.from) {
                                    if (!range.to)
                                      setRange({ from: range.from, to: range.from });
                                    setPeriod("custom");
                                    setPage(1);
                                    setCalendarOpen(false);
                                  }
                                }}
                                disabled={!range?.from}
                                className="px-4 py-1.5 rounded-lg text-sm font-semibold transition-all disabled:opacity-40"
                                style={{ backgroundColor: "#22c55e", color: "#ffffff" }}
                              >
                                Qo'llash
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Chiqish */}
                    <button
                      onClick={() => setTvMode(false)}
                      className="flex items-center gap-2 px-4 h-10 rounded-lg text-sm font-medium transition-colors border"
                      style={{
                        backgroundColor: "var(--color-card-bg)",
                        borderColor: "var(--color-border)",
                        color: "var(--text-primary)",
                      }}
                      title="Chiqish (ESC)"
                    >
                      <X size={16} />
                      Chiqish
                    </button>
                  </div>
                </div>

                {/* Jadval */}
                <div className="flex-1 overflow-auto px-8 py-4">
                  <table className="w-full">
                    <thead>
                      <tr
                        className="text-left text-secondary"
                        style={{ borderBottom: "2px solid var(--color-border)" }}
                      >
                        <th className="py-4 px-4 text-base font-bold uppercase tracking-wider w-20">
                          #
                        </th>
                        <th className="py-4 px-4 text-base font-bold uppercase tracking-wider">
                          Menejer
                        </th>
                        <th className="py-4 px-4 text-base font-bold uppercase tracking-wider text-center">
                          Me'zonlar
                        </th>
                        <th className="py-4 px-4 text-base font-bold uppercase tracking-wider text-center">
                          Sotuvlar
                        </th>
                        <th className="py-4 px-4 text-base font-bold uppercase tracking-wider text-center">
                          Umumiy ball
                        </th>
                        <th className="py-4 px-4 text-base font-bold uppercase tracking-wider text-center">
                          Qo'ng'iroqlar
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRatings.map((r, i) => (
                        <tr
                          key={r.manager.id}
                          style={{
                            borderBottom: "1px solid var(--color-border)",
                            backgroundColor:
                              i === 0
                                ? "rgba(250,204,21,0.10)"
                                : i === 1
                                ? "rgba(156,163,175,0.08)"
                                : i === 2
                                ? "rgba(217,119,87,0.08)"
                                : "transparent",
                          }}
                        >
                          <td className="py-4 px-4">
                            <span className="text-4xl">
                              {i === 0 && "🥇"}
                              {i === 1 && "🥈"}
                              {i === 2 && "🥉"}
                              {i > 2 && (
                                <span className="text-2xl font-black text-secondary">
                                  {i + 1}
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="py-4 px-4">
                            <div
                              className="text-xl font-bold"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {r.manager.name}
                            </div>
                          </td>
                          <td className="py-4 px-4 text-center">
                            <span
                              className="text-sm font-bold px-3 py-1 rounded-full"
                              style={{
                                backgroundColor:
                                  r.criteriaScore >= 80
                                    ? "rgba(34,197,94,0.18)"
                                    : r.criteriaScore >= 60
                                    ? "rgba(245,158,11,0.18)"
                                    : "rgba(239,68,68,0.18)",
                                color:
                                  r.criteriaScore >= 80
                                    ? "#22c55e"
                                    : r.criteriaScore >= 60
                                    ? "#f59e0b"
                                    : "#ef4444",
                              }}
                            >
                              {r.criteriaScore}%
                            </span>
                          </td>
                          <td
                            className="py-4 px-4 text-center text-xl font-bold"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {r.sales}
                          </td>
                          <td className="py-4 px-4 text-center">
                            <span
                              className="text-sm font-bold px-3 py-1 rounded-full"
                              style={{
                                backgroundColor:
                                  r.overallScore >= 80
                                    ? "rgba(34,197,94,0.18)"
                                    : r.overallScore >= 60
                                    ? "rgba(245,158,11,0.18)"
                                    : "rgba(239,68,68,0.18)",
                                color:
                                  r.overallScore >= 80
                                    ? "#22c55e"
                                    : r.overallScore >= 60
                                    ? "#f59e0b"
                                    : "#ef4444",
                              }}
                            >
                              {r.overallScore}%
                            </span>
                          </td>
                          <td
                            className="py-4 px-4 text-center text-xl font-bold"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {r.callsCount}
                          </td>
                        </tr>
                      ))}
                      {filteredRatings.length === 0 && (
                        <tr>
                          <td
                            colSpan={6}
                            className="py-16 text-center text-lg text-secondary"
                          >
                            Ma'lumotlar topilmadi
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {totalItems > 0 && (
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-4 border-t border-border/50 mt-2">
                <span className="text-sm text-secondary">
                  {fromItem}dan {toItem}gacha jami natijalar {totalItems}ta
                </span>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-secondary">Har bir sahifaga</span>
                    <select
                      value={perPage}
                      onChange={(e) => {
                        setPerPage(Number(e.target.value));
                        setPage(1);
                      }}
                      className="px-2 py-1 bg-card border border-border rounded-lg text-sm cursor-pointer focus:outline-none focus:ring-1 focus:ring-accent"
                    >
                      <option value={10}>10</option>
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                    </select>
                  </div>

                  {totalPages > 1 && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        className="px-2 py-1 text-sm text-secondary hover:opacity-70 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        ←
                      </button>
                      {Array.from({ length: totalPages }, (_, i) => (
                        <button
                          key={i + 1}
                          onClick={() => setPage(i + 1)}
                          className={`px-2.5 py-1 text-sm rounded-lg ${
                            currentPage === i + 1
                              ? "bg-accent text-white"
                              : "text-secondary hover:opacity-70"
                          }`}
                        >
                          {i + 1}
                        </button>
                      ))}
                      <button
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages}
                        className="px-2 py-1 text-sm text-secondary hover:opacity-70 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        →
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </Card>
  );
};

// ─── Asosiy sahifa: 2 tab (Audit | Sotuv) ──────────────────────────
const RatingPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<"audit" | "sales">("audit");

  return (
    <div className="space-y-6 overflow-hidden pb-8">
      {/* Tabs */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div
          className="flex gap-1 p-1 rounded-xl border border-border"
          style={{ backgroundColor: "var(--color-primary)" }}
        >
          <button
            onClick={() => setActiveTab("audit")}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              activeTab === "audit" ? "bg-accent" : "hover:opacity-80"
            }`}
            style={{
              color: activeTab === "audit" ? "#ffffff" : "var(--color-secondary)",
            }}
          >
            Audit
          </button>
          <button
            onClick={() => setActiveTab("sales")}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              activeTab === "sales" ? "bg-accent" : "hover:opacity-80"
            }`}
            style={{
              color: activeTab === "sales" ? "#ffffff" : "var(--color-secondary)",
            }}
          >
            Sotuv
          </button>
        </div>
      </div>

      {activeTab === "audit" && <AuditLeaderboardTable />}
      {activeTab === "sales" && <SalesLeaderboardTable />}
    </div>
  );
};

export default RatingPage;
