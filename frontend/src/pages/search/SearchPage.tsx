import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Search,
  Sparkles,
  Phone,
  Calendar as CalendarIcon,
  X,
  MessageCircle,
  User,
  Wrench,
  Users as UsersIcon,
  Headphones,
  History as HistoryIcon,
  PhoneCall,
  ChevronLeft,
  ChevronRight,
  Award,
  Filter as FilterIcon,
} from "lucide-react";
import { DayPicker, DateRange } from "react-day-picker";
import { uz } from "date-fns/locale";
import "react-day-picker/style.css";
import { searchService } from "../../services/search.service";
import {
  ConversationSearchResult,
  ConversationSearchSource,
  AudioSearchResult,
  AudioSearchResponse,
} from "../../types";
import { managersService } from "../../services/managers.service";
import FilterPresetDropdown from "../../components/FilterPresetDropdown";
import { FilterPresetCriteria } from "../../services/filter-preset.service";

const EXAMPLE_QUESTIONS = [
  "Oxirgi haftada qaysi mijozlarda narx e'tirozi bo'ldi?",
  "Qaysi qo'ng'iroqlarda mijoz CEO yoki direktor bilan gaplashishni so'radi?",
  "Kimlar 'o'ylayman' dedi va qaytarilmadi?",
  "Mijoz chegirma so'ragan qo'ng'iroqlar",
];

const UZ_MONTHS_SHORT = [
  "yan", "fev", "mar", "apr", "may", "iyn",
  "iyl", "avg", "sen", "okt", "noy", "dek",
];
const formatUzDate = (d: Date): string =>
  `${d.getDate()} ${UZ_MONTHS_SHORT[d.getMonth()]}`;

const toLocalDateStr = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

// "MM:SS" yoki "HH:MM:SS" → soniya. Noto'g'ri format bo'lsa 0.
const parseTimeToSeconds = (ts: string | null | undefined): number => {
  if (!ts) return 0;
  const parts = ts.split(":").map((p) => parseInt(p, 10));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
};

// Audio ga link — agar timestamp bo'lsa transkripsiya sahifasiga ?t= bilan
const buildAudioLink = (audioId: string, ts: string | null): string => {
  const seconds = parseTimeToSeconds(ts);
  if (seconds > 0) return `/audio/${audioId}/transcription?t=${seconds}`;
  return `/audio/${audioId}`;
};

const defaultRange = (): DateRange => {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);
  return { from, to };
};

// ── Session cache — qidiruv natijasi sahifa ochilganda saqlansin ──
const SESSION_KEY = "ai-search-session";
interface SessionState {
  question: string;
  result: ConversationSearchResult | null;
  dateFrom?: string;
  dateTo?: string;
}
const loadSession = (): SessionState | null => {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};
const saveSession = (s: SessionState) => {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
  } catch {}
};

// ── Qidiruv tarixi (localStorage) ──────────────────────
const HISTORY_KEY = "ai-search-history";
const HISTORY_LIMIT = 10;

const loadHistory = (): string[] => {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};
const saveHistory = (list: string[]) => {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, HISTORY_LIMIT)));
  } catch {}
};

// ── Tab tanlovi — session bo'yicha eslaydi ──────────────
// EDIT-044 — "best" tab qo'shildi (eng yaxshi audio'lar — "avliyo qidiruv")
type SearchTab = "ai" | "audio" | "best";
const TAB_KEY = "ai-search-tab";
const loadTab = (): SearchTab => {
  try {
    const v = sessionStorage.getItem(TAB_KEY);
    if (v === "audio") return "audio";
    if (v === "best") return "best";
    return "ai";
  } catch {
    return "ai";
  }
};
const saveTab = (t: SearchTab) => {
  try {
    sessionStorage.setItem(TAB_KEY, t);
  } catch {}
};

const SearchPage: React.FC = () => {
  // Session cache'dan dastlabki state (qaytib kelganda tiklash)
  const cached = loadSession();
  const [tab, setTab] = useState<SearchTab>(() => loadTab());
  const [question, setQuestion] = useState(cached?.question || "");
  const [range, setRange] = useState<DateRange | undefined>(() => {
    if (cached?.dateFrom && cached?.dateTo) {
      return {
        from: new Date(cached.dateFrom),
        to: new Date(cached.dateTo),
      };
    }
    return defaultRange();
  });
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [result, setResult] = useState<ConversationSearchResult | null>(
    cached?.result || null
  );
  const [focusedRef, setFocusedRef] = useState<number | null>(null);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestIndex, setSuggestIndex] = useState(-1);
  const [history, setHistory] = useState<string[]>(() => loadHistory());
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const searchBarRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const sourceRefs = useRef<Record<number, HTMLDivElement | null>>({});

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

  // Suggest dropdown — search bar'dan tashqariga bosilganda yopiladi
  useEffect(() => {
    if (!suggestOpen) return;
    const handler = (e: MouseEvent) => {
      if (
        searchBarRef.current &&
        !searchBarRef.current.contains(e.target as Node)
      ) {
        setSuggestOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [suggestOpen]);

  // Tarix + misollarni bitta ro'yxatga yig'ish va query'ga mos filter
  // { text, isHistory } strukturasi — renderda history ga clock + X ko'rsatish uchun
  const filteredSuggestions = useMemo(() => {
    const q = question.trim().toLowerCase();
    const items: Array<{ text: string; isHistory: boolean }> = [];

    // 1) History — dublikatsiz, eng yaqinda yozilgan birinchi
    for (const h of history) {
      if (!q || h.toLowerCase().includes(q)) {
        items.push({ text: h, isHistory: true });
      }
    }
    // 2) Misollar — history'da yo'q bo'lganlar
    const historySet = new Set(history.map((h) => h.toLowerCase()));
    for (const ex of EXAMPLE_QUESTIONS) {
      if (historySet.has(ex.toLowerCase())) continue;
      if (!q || ex.toLowerCase().includes(q)) {
        items.push({ text: ex, isHistory: false });
      }
    }
    return items;
  }, [question, history]);

  // History'ga yangi savol qo'shish (eng yuqoriga, dublikatsiz)
  const pushToHistory = (text: string) => {
    const v = text.trim();
    if (!v) return;
    const next = [v, ...history.filter((h) => h.toLowerCase() !== v.toLowerCase())].slice(
      0,
      HISTORY_LIMIT
    );
    setHistory(next);
    saveHistory(next);
  };

  // Bitta history element'ni o'chirish
  const removeFromHistory = (text: string) => {
    const next = history.filter((h) => h !== text);
    setHistory(next);
    saveHistory(next);
  };

  // Hamma history'ni tozalash
  const clearHistory = () => {
    setHistory([]);
    saveHistory([]);
  };

  const mut = useMutation({
    mutationFn: () =>
      searchService.ask(question, {
        dateFrom: range?.from ? toLocalDateStr(range.from) : undefined,
        dateTo: range?.to ? toLocalDateStr(range.to) : undefined,
      }),
    onSuccess: (data) => {
      setResult(data);
      setFocusedRef(null);
      pushToHistory(question);
      saveSession({
        question,
        result: data,
        dateFrom: range?.from?.toISOString(),
        dateTo: range?.to?.toISOString(),
      });
    },
  });

  const submit = () => {
    if (question.trim().length < 3) return;
    mut.mutate();
  };

  const rangeLabel = (): string => {
    if (!range?.from) return "Sana tanlang";
    if (!range.to) return formatUzDate(range.from);
    return `${formatUzDate(range.from)} — ${formatUzDate(range.to)}`;
  };

  // [1] [2] ref'larga ko'chish
  const scrollToRef = (n: number) => {
    const el = sourceRefs.current[n];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setFocusedRef(n);
      setTimeout(() => setFocusedRef(null), 2000);
    }
  };

  // Tab almashishida session'ga saqlaymiz
  const switchTab = (t: SearchTab) => {
    setTab(t);
    saveTab(t);
  };

  return (
    <div className="px-4 md:px-6 py-6 max-w-7xl mx-auto">
      {/* ── Header + Tablar ─────────────────────── */}
      <div className="mb-5">
        <h1
          className="text-2xl font-bold flex items-center gap-2"
          style={{ color: "var(--text-primary)" }}
        >
          {tab === "ai" ? (
            <>
              <Sparkles size={24} style={{ color: "#3b5ef5" }} />
              AI Mode
            </>
          ) : tab === "best" ? (
            <>
              <Award size={24} style={{ color: "#eab308" }} />
              Avliyo qidiruv
            </>
          ) : (
            <>
              <Search size={24} style={{ color: "#3b5ef5" }} />
              Audio Qidiruv
            </>
          )}
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
          {tab === "ai"
            ? "Qo'ng'iroqlardan aniq, kontekst bilan javob va yechim"
            : tab === "best"
            ? "Eng yuqori ball olgan audiolarni topish — mijoz, sotuvchi yoki so'z bo'yicha filterlash. Avliyo darslari uchun ideal."
            : "Telefon raqami yoki kalit so'z bo'yicha audiolarni topish (mijoz ismi, kurs nomi, viloyat, ibora va h.k.)"}
        </p>

        {/* Tab tugmalari */}
        <div
          className="mt-4 inline-flex items-center gap-1 p-1 rounded-xl border"
          style={{
            borderColor: "var(--color-border)",
            backgroundColor: "var(--color-card-bg)",
          }}
        >
          <button
            onClick={() => switchTab("ai")}
            className="px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-all"
            style={{
              backgroundColor: tab === "ai" ? "#3b5ef5" : "transparent",
              color: tab === "ai" ? "#fff" : "var(--text-secondary)",
            }}
          >
            <Sparkles size={14} />
            AI savol-javob
          </button>
          <button
            onClick={() => switchTab("audio")}
            className="px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-all"
            style={{
              backgroundColor: tab === "audio" ? "#3b5ef5" : "transparent",
              color: tab === "audio" ? "#fff" : "var(--text-secondary)",
            }}
          >
            <Headphones size={14} />
            Audio qidiruv
          </button>
          {/* EDIT-044 — "Avliyo qidiruv" tab (eng yuqori score'li audiolar) */}
          <button
            onClick={() => switchTab("best")}
            className="px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-all"
            style={{
              backgroundColor: tab === "best" ? "#eab308" : "transparent",
              color: tab === "best" ? "#1a1a1a" : "var(--text-secondary)",
            }}
          >
            <Award size={14} />
            Avliyo
          </button>
        </div>
      </div>

      {tab === "best" ? <BestCallsPanel /> : tab === "audio" ? <AudioSearchPanel /> : <AiQAPanel
        question={question}
        setQuestion={setQuestion}
        range={range}
        setRange={setRange}
        calendarOpen={calendarOpen}
        setCalendarOpen={setCalendarOpen}
        result={result}
        setResult={setResult}
        focusedRef={focusedRef}
        setFocusedRef={setFocusedRef}
        suggestOpen={suggestOpen}
        setSuggestOpen={setSuggestOpen}
        suggestIndex={suggestIndex}
        setSuggestIndex={setSuggestIndex}
        history={history}
        removeFromHistory={removeFromHistory}
        clearHistory={clearHistory}
        filteredSuggestions={filteredSuggestions}
        popoverRef={popoverRef}
        searchBarRef={searchBarRef}
        inputRef={inputRef}
        sourceRefs={sourceRefs}
        mut={mut}
        submit={submit}
        rangeLabel={rangeLabel}
        scrollToRef={scrollToRef}
      />}
    </div>
  );
};

/* ────────────────────────────────────────────────────────────────────────
 * AI Q&A panel — eski AI Mode sahifa kontenti, alohida komponentga ko'chirildi.
 * Tab almashishida props orqali state'ni saqlab qoladi.
 * ──────────────────────────────────────────────────────────────────────── */

interface AiQAPanelProps {
  question: string;
  setQuestion: React.Dispatch<React.SetStateAction<string>>;
  range: DateRange | undefined;
  setRange: React.Dispatch<React.SetStateAction<DateRange | undefined>>;
  calendarOpen: boolean;
  setCalendarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  result: ConversationSearchResult | null;
  setResult: React.Dispatch<React.SetStateAction<ConversationSearchResult | null>>;
  focusedRef: number | null;
  setFocusedRef: React.Dispatch<React.SetStateAction<number | null>>;
  suggestOpen: boolean;
  setSuggestOpen: React.Dispatch<React.SetStateAction<boolean>>;
  suggestIndex: number;
  setSuggestIndex: React.Dispatch<React.SetStateAction<number>>;
  history: string[];
  removeFromHistory: (text: string) => void;
  clearHistory: () => void;
  filteredSuggestions: Array<{ text: string; isHistory: boolean }>;
  popoverRef: React.MutableRefObject<HTMLDivElement | null>;
  searchBarRef: React.MutableRefObject<HTMLDivElement | null>;
  inputRef: React.MutableRefObject<HTMLInputElement | null>;
  sourceRefs: React.MutableRefObject<Record<number, HTMLDivElement | null>>;
  mut: ReturnType<typeof useMutation<ConversationSearchResult, unknown, void, unknown>>;
  submit: () => void;
  rangeLabel: () => string;
  scrollToRef: (n: number) => void;
}

const AiQAPanel: React.FC<AiQAPanelProps> = ({
  question, setQuestion, range, setRange, calendarOpen, setCalendarOpen,
  result, setResult, focusedRef, setFocusedRef, suggestOpen, setSuggestOpen,
  suggestIndex, setSuggestIndex, history, removeFromHistory, clearHistory,
  filteredSuggestions, popoverRef, searchBarRef, inputRef, sourceRefs,
  mut, submit, rangeLabel, scrollToRef,
}) => {
  return (
    <>
      {/* Old AI Mode content (search bar, result blocks) — keyingi <div ref={searchBarRef}> dan boshlanadi */}

      {/* ── Search bar ──────────────────────────── */}
      <div
        ref={searchBarRef}
        onClick={(e) => {
          // Agar tugma/popover ichida bo'lmasa — inputga focus bering
          const target = e.target as HTMLElement;
          if (target.closest("button, a, input, [data-nofocus]")) return;
          inputRef.current?.focus();
        }}
        className="relative rounded-2xl border p-2 flex items-center gap-2 mb-5 flex-wrap cursor-text"
        style={{
          backgroundColor: "transparent",
          borderColor: "var(--color-border)",
        }}
      >
        <div className="flex-1 min-w-[240px] relative flex items-center">
          <Search
            size={18}
            className="absolute left-3"
            style={{ color: "var(--text-secondary)" }}
          />
          <input
            ref={inputRef}
            type="text"
            value={question}
            onChange={(e) => {
              setQuestion(e.target.value);
              setSuggestOpen(true);
              setSuggestIndex(-1);
            }}
            onFocus={() => setSuggestOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" && suggestOpen && filteredSuggestions.length > 0) {
                e.preventDefault();
                setSuggestIndex((i) => Math.min(i + 1, filteredSuggestions.length - 1));
              } else if (e.key === "ArrowUp" && suggestOpen) {
                e.preventDefault();
                setSuggestIndex((i) => Math.max(i - 1, -1));
              } else if (e.key === "Escape") {
                setSuggestOpen(false);
                setSuggestIndex(-1);
              } else if (e.key === "Enter") {
                if (suggestIndex >= 0 && filteredSuggestions[suggestIndex]) {
                  setQuestion(filteredSuggestions[suggestIndex].text);
                  setSuggestOpen(false);
                  setSuggestIndex(-1);
                } else {
                  setSuggestOpen(false);
                  submit();
                }
              }
            }}
            placeholder="Biror savol bering..."
            className="w-full pl-10 pr-9 py-2.5 bg-transparent focus:outline-none text-sm"
            style={{ color: "var(--text-primary)" }}
          />
          {(question || result) && (
            <button
              onClick={() => {
                setQuestion("");
                setResult(null);
                setSuggestOpen(false);
                setSuggestIndex(-1);
                setFocusedRef(null);
                try {
                  sessionStorage.removeItem(SESSION_KEY);
                } catch {}
              }}
              className="absolute right-2 w-6 h-6 rounded-full flex items-center justify-center transition-all hover:opacity-80"
              style={{
                backgroundColor: "var(--color-bg)",
                color: "var(--text-secondary)",
              }}
              title="Tozalash (Esc)"
              aria-label="Tozalash"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Calendar */}
        <div className="relative" ref={popoverRef}>
          <button
            onClick={() => setCalendarOpen((v) => !v)}
            className="flex items-center gap-2 px-3 py-2 rounded-xl border text-sm font-medium transition-all"
            style={{
              backgroundColor: "var(--color-bg)",
              borderColor: "var(--color-border)",
              color: "var(--text-primary)",
            }}
          >
            <CalendarIcon size={15} />
            <span className="hidden sm:inline">{rangeLabel()}</span>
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
                  onClick={() => setRange(defaultRange())}
                  className="text-xs font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  30 kun
                </button>
                <button
                  onClick={() => setCalendarOpen(false)}
                  className="px-4 py-1.5 rounded-lg text-sm font-semibold"
                  style={{ backgroundColor: "#3b5ef5", color: "#fff" }}
                >
                  Qo'llash
                </button>
              </div>
            </div>
          )}
        </div>

        <button
          onClick={submit}
          disabled={question.trim().length < 3 || mut.isPending}
          className="px-5 py-2.5 rounded-xl font-medium disabled:opacity-50 transition-all"
          style={{ backgroundColor: "#3b5ef5", color: "#fff" }}
        >
          {mut.isPending ? "Qidirilmoqda..." : "Qidirish"}
        </button>

        {/* ── Suggest dropdown (YouTube uslubi) ─────── */}
        {suggestOpen && filteredSuggestions.length > 0 && (
          <div
            className="absolute left-0 right-0 top-full mt-2 z-40 rounded-2xl shadow-2xl border overflow-hidden"
            style={{
              backgroundColor: "var(--color-card-bg)",
              borderColor: "var(--color-border)",
            }}
          >
            {filteredSuggestions.map((item, idx) => {
              const active = idx === suggestIndex;
              const s = item.text;
              // Foydalanuvchi yozgan qismni bold qilish
              const q = question.trim();
              const renderHighlighted = () => {
                if (!q) return s;
                const lower = s.toLowerCase();
                const qLower = q.toLowerCase();
                const matchIdx = lower.indexOf(qLower);
                if (matchIdx < 0) return s;
                return (
                  <>
                    {s.slice(0, matchIdx)}
                    <strong style={{ color: "var(--text-primary)" }}>
                      {s.slice(matchIdx, matchIdx + q.length)}
                    </strong>
                    {s.slice(matchIdx + q.length)}
                  </>
                );
              };
              return (
                <div
                  key={`${item.isHistory ? "h" : "e"}-${s}`}
                  onMouseEnter={() => setSuggestIndex(idx)}
                  className="group w-full flex items-center gap-2 pl-4 pr-2 py-2.5 text-sm transition-colors"
                  style={{
                    backgroundColor: active
                      ? "rgba(59,94,245,0.08)"
                      : "transparent",
                  }}
                >
                  <button
                    onClick={() => {
                      setQuestion(s);
                      setSuggestOpen(false);
                      setSuggestIndex(-1);
                    }}
                    className="flex-1 flex items-center gap-3 text-left min-w-0"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {item.isHistory ? (
                      <HistoryIcon
                        size={14}
                        className="flex-shrink-0"
                        style={{ color: "var(--text-secondary)" }}
                      />
                    ) : (
                      <Search
                        size={14}
                        className="flex-shrink-0"
                        style={{ color: "var(--text-secondary)" }}
                      />
                    )}
                    <span className="truncate">{renderHighlighted()}</span>
                  </button>

                  {/* X tugma — faqat history elementlarida (doim ko'rinadi) */}
                  {item.isHistory && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFromHistory(s);
                      }}
                      onMouseDown={(e) => e.preventDefault()}
                      className="flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center transition-all hover:bg-white/10"
                      style={{ color: "var(--text-secondary)" }}
                      title="Tarixdan o'chirish"
                      aria-label="O'chirish"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              );
            })}

            {/* Hamma tarixni tozalash footer (faqat history bor bo'lsa) */}
            {history.length > 0 && (
              <div
                className="flex items-center justify-between border-t px-4 py-2"
                style={{ borderColor: "var(--color-border)" }}
              >
                <span
                  className="text-[10px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-secondary)", opacity: 0.7 }}
                >
                  Qidiruv tarixi
                </span>
                <button
                  onClick={() => {
                    clearHistory();
                  }}
                  className="text-xs font-medium hover:underline"
                  style={{ color: "#ef4444" }}
                >
                  Hammasini tozalash
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Loading ─────────────────────────────── */}
      {mut.isPending && (
        <div
          className="rounded-2xl border p-8 text-center"
          style={{
            backgroundColor: "var(--color-card-bg)",
            borderColor: "var(--color-border)",
          }}
        >
          <Sparkles
            size={24}
            className="mx-auto mb-2 animate-pulse"
            style={{ color: "#3b5ef5" }}
          />
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            Transkripsiyalar tahlil qilinmoqda...
          </p>
        </div>
      )}

      {/* ── Result ──────────────────────────────── */}
      {result && (
        <div className="space-y-4">
          {/* 1) Statistika tepada — faqat mazmunli javob bo'lsa va natija bor bo'lsa */}
          {result.sources.length > 0 && (
            <StatsBar result={result} />
          )}

          {/* 2) AI javob */}
          <div
            className="rounded-2xl border p-5"
            style={{
              backgroundColor: "var(--color-card-bg)",
              borderColor: "var(--color-border)",
            }}
          >
            <AiMarkdown markdown={result.answer} onRefClick={scrollToRef} />
          </div>

          {/* 3) Batafsil kartalar — faqat AI tahlil qilgan qo'ng'iroqlar */}
          {result.sources.length > 0 && (
            <div className="space-y-3">
              <h2
                className="text-base font-bold flex items-center gap-2 px-1"
                style={{ color: "var(--text-primary)" }}
              >
                <Phone size={18} style={{ color: "#3b5ef5" }} />
                Batafsil qo'ng'iroqlar ({result.sources.length})
              </h2>

              {result.sources.map((s, i) => (
                <SourceCard
                  key={s.audioFileId}
                  source={s}
                  index={i + 1}
                  isFocused={focusedRef === i + 1}
                  innerRef={(el) => (sourceRefs.current[i + 1] = el)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
};

// ── Markdown renderer + [N] ref'larga click ────────────
const AiMarkdown: React.FC<{
  markdown: string;
  onRefClick: (n: number) => void;
}> = ({ markdown, onRefClick }) => {
  // [N] ni special placeholder'ga almashtirib, ReactMarkdown'da custom render
  const processed = useMemo(
    () => markdown.replace(/\[(\d+)\]/g, "`__REF_$1__`"),
    [markdown]
  );

  return (
    <div
      className="prose-ai max-w-none"
      style={{ color: "var(--text-primary)" }}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => (
            <p className="my-2 text-[15px] leading-relaxed">{children}</p>
          ),
          strong: ({ children }) => (
            <strong
              className="font-bold"
              style={{ color: "var(--text-primary)" }}
            >
              {children}
            </strong>
          ),
          ul: ({ children }) => (
            <ul className="my-3 space-y-1.5 list-disc pl-5">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="my-3 space-y-1.5 list-decimal pl-5">{children}</ol>
          ),
          li: ({ children }) => (
            <li className="text-[15px] leading-relaxed">{children}</li>
          ),
          h1: ({ children }) => (
            <h1 className="text-lg font-bold mt-4 mb-2">{children}</h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-base font-bold mt-4 mb-2">{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-sm font-bold mt-3 mb-2 uppercase tracking-wider">
              {children}
            </h3>
          ),
          blockquote: ({ children }) => (
            <blockquote
              className="border-l-4 pl-3 my-3 italic text-sm"
              style={{
                borderColor: "#f59e0b",
                backgroundColor: "rgba(245,158,11,0.06)",
                color: "var(--text-secondary)",
              }}
            >
              {children}
            </blockquote>
          ),
          code: ({ children }) => {
            const text = String(children);
            const refMatch = text.match(/^__REF_(\d+)__$/);
            if (refMatch) {
              const n = Number(refMatch[1]);
              return (
                <button
                  onClick={() => onRefClick(n)}
                  className="inline-flex items-center justify-center text-[10px] font-bold px-1.5 py-0.5 rounded mx-0.5 align-middle transition-all hover:scale-110"
                  style={{
                    backgroundColor: "rgba(59,94,245,0.15)",
                    color: "#3b5ef5",
                    minWidth: 20,
                  }}
                  title={`Manba ${n} — ko'rish`}
                >
                  {n}
                </button>
              );
            }
            return (
              <code
                className="px-1.5 py-0.5 rounded text-[13px] font-mono"
                style={{
                  backgroundColor: "rgba(139,92,246,0.12)",
                  color: "var(--text-primary)",
                }}
              >
                {children}
              </code>
            );
          },
          a: ({ children, href }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
              style={{ color: "#3b5ef5" }}
            >
              {children}
            </a>
          ),
        }}
      >
        {processed}
      </ReactMarkdown>
    </div>
  );
};

// ── Adaptive stats bar (tepada, faqat mazmunli statlar) ─────
interface StatItem {
  label: string;
  value: number | string;
  icon: React.ReactNode;
  color: string;
}

const StatsBar: React.FC<{ result: ConversationSearchResult }> = ({
  result,
}) => {
  const stats: StatItem[] = [];
  if (result.stats.totalCalls > 0) {
    stats.push({
      label: "Qo'ng'iroq",
      value: result.stats.totalCalls,
      icon: <Headphones size={18} />,
      color: "#3b5ef5",
    });
  }
  if (result.stats.uniqueClients > 0) {
    stats.push({
      label: "Mijoz",
      value: result.stats.uniqueClients,
      icon: <User size={18} />,
      color: "#22c55e",
    });
  }
  if (result.stats.uniqueManagers > 0) {
    stats.push({
      label: "Menejer",
      value: result.stats.uniqueManagers,
      icon: <UsersIcon size={18} />,
      color: "#f59e0b",
    });
  }
  if (result.stats.topPhrases.length > 0) {
    stats.push({
      label: "Iboralar",
      value: result.stats.topPhrases.length,
      icon: <MessageCircle size={18} />,
      color: "#8b5cf6",
    });
  }

  if (stats.length === 0) return null;

  return (
    <div className="space-y-3">
      <div
        className="grid gap-3"
        style={{
          gridTemplateColumns: `repeat(auto-fit, minmax(180px, 1fr))`,
        }}
      >
        {stats.map((s) => (
          <div
            key={s.label}
            className="rounded-xl border p-4 flex items-center gap-3"
            style={{
              backgroundColor: "var(--color-card-bg)",
              borderColor: "var(--color-border)",
            }}
          >
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{ backgroundColor: `${s.color}22`, color: s.color }}
            >
              {s.icon}
            </div>
            <div className="min-w-0">
              <p
                className="text-[11px] font-bold uppercase tracking-wider"
                style={{ color: "var(--text-secondary)", opacity: 0.75 }}
              >
                {s.label}
              </p>
              <p
                className="text-2xl font-black leading-none mt-0.5"
                style={{ color: "var(--text-primary)" }}
              >
                {s.value}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Top iboralar — pill'lar ko'rinishida */}
      {result.stats.topPhrases.length > 0 && (
        <div
          className="rounded-xl border p-3 flex flex-wrap items-center gap-2"
          style={{
            backgroundColor: "var(--color-card-bg)",
            borderColor: "var(--color-border)",
          }}
        >
          <span
            className="text-[10px] font-bold uppercase tracking-wider mr-1"
            style={{ color: "var(--text-secondary)", opacity: 0.75 }}
          >
            Top iboralar:
          </span>
          {result.stats.topPhrases.map((p, i) => (
            <span
              key={i}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium"
              style={{
                backgroundColor: "rgba(139,92,246,0.15)",
                color: "var(--text-primary)",
              }}
            >
              {p.phrase}
              <span
                className="text-[10px] font-bold px-1.5 rounded-full"
                style={{ backgroundColor: "#8b5cf6", color: "#fff" }}
              >
                {p.count}
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

// ── SourceCard — har qo'ng'iroq uchun batafsil ─────────
const SourceCard: React.FC<{
  source: ConversationSearchSource;
  index: number;
  isFocused: boolean;
  innerRef: (el: HTMLDivElement | null) => void;
}> = ({ source: s, index, isFocused, innerRef }) => (
  <div
    ref={innerRef}
    className="rounded-2xl border overflow-hidden transition-all"
    style={{
      backgroundColor: "var(--color-card-bg)",
      borderColor: isFocused ? "#3b5ef5" : "var(--color-border)",
      boxShadow: isFocused ? "0 0 0 3px rgba(59,94,245,0.15)" : "none",
    }}
  >
    {/* Header */}
    <div
      className="flex items-center justify-between gap-3 px-4 py-3 border-b flex-wrap"
      style={{ borderColor: "var(--color-border)" }}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span
          className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs font-bold flex-shrink-0"
          style={{
            backgroundColor: "rgba(59,94,245,0.15)",
            color: "#3b5ef5",
          }}
        >
          {index}
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Phone size={14} style={{ color: "var(--text-secondary)" }} />
            <span
              className="font-semibold text-sm"
              style={{ color: "var(--text-primary)" }}
            >
              {s.clientName || s.clientPhone || "Nomalum"}
            </span>
            {s.clientName && s.clientPhone && (
              <span
                className="text-xs"
                style={{ color: "var(--text-secondary)" }}
              >
                · {s.clientPhone}
              </span>
            )}
          </div>
          {s.managerName && (
            <div
              className="text-xs mt-0.5"
              style={{ color: "var(--text-secondary)" }}
            >
              Menejer: {s.managerName}
              {s.callDate && (
                <> · {new Date(s.callDate).toLocaleDateString("uz-UZ")}</>
              )}
            </div>
          )}
        </div>
      </div>
      <Link
        to={buildAudioLink(s.audioFileId, s.timestamp)}
        className="text-xs font-semibold px-3 py-1.5 rounded-lg inline-flex items-center gap-1"
        style={{
          backgroundColor: "rgba(59,94,245,0.1)",
          color: "#3b5ef5",
        }}
      >
        {s.timestamp && s.timestamp !== "00:00" ? (
          <>▶ {s.timestamp}ga o'tish</>
        ) : (
          <>Qo'ng'iroqqa o'tish →</>
        )}
      </Link>
    </div>

    {/* Body */}
    <div className="p-4 space-y-3">
      {/* Kontekst — ixcham, kichik, faqat agar mazmunli bo'lsa */}
      {s.context && s.context.trim().length > 0 && (
        <p
          className="text-xs leading-relaxed"
          style={{ color: "var(--text-secondary)" }}
        >
          <span
            className="text-[10px] font-bold uppercase tracking-wider mr-2"
            style={{ color: "#06b6d4" }}
          >
            Kontekst:
          </span>
          {s.context}
        </p>
      )}

      {s.clientQuote && (
        <div
          className="rounded-lg p-3 border-l-4"
          style={{
            backgroundColor: "rgba(245,158,11,0.08)",
            borderColor: "#f59e0b",
          }}
        >
          <div
            className="flex items-center gap-1.5 mb-1 text-[10px] font-bold uppercase tracking-wider"
            style={{ color: "#f59e0b" }}
          >
            <User size={11} />
            Mijoz aytdi
          </div>
          <p
            className="text-sm italic"
            style={{ color: "var(--text-primary)" }}
          >
            "{s.clientQuote}"
          </p>
        </div>
      )}

      {s.managerResponse && (
        <div
          className="rounded-lg p-3 border-l-4"
          style={{
            backgroundColor: "rgba(107,114,128,0.08)",
            borderColor: "#6b7280",
          }}
        >
          <div
            className="flex items-center gap-1.5 mb-1 text-[10px] font-bold uppercase tracking-wider"
            style={{ color: "#6b7280" }}
          >
            <Phone size={11} />
            Menejer javobi
          </div>
          <p
            className="text-sm italic"
            style={{ color: "var(--text-primary)" }}
          >
            "{s.managerResponse}"
          </p>
        </div>
      )}

      <div
        className="rounded-lg p-3 border-l-4"
        style={{
          backgroundColor: "rgba(34,197,94,0.08)",
          borderColor: "#22c55e",
        }}
      >
        <div
          className="flex items-center gap-1.5 mb-1 text-[10px] font-bold uppercase tracking-wider"
          style={{ color: "#22c55e" }}
        >
          <Wrench size={11} />
          Tavsiya qilingan yechim
        </div>
        <p
          className="text-sm leading-relaxed"
          style={{ color: "var(--text-primary)" }}
        >
          {s.suggestedSolution}
        </p>
      </div>
    </div>
  </div>
);

/* ────────────────────────────────────────────────────────────────────────
 * EDIT-029 / EDIT-030 — Audio Search Panel
 *
 * Telefon raqami yoki kalit so'z bo'yicha audiolarni qidirish:
 *   - Auto-detect: matn raqamga o'xshasa, phone sifatida ishlaydi
 *   - Filter: sotuvchi, sana
 *   - Saqlangan filtr presetlari (EDIT-005 — FilterPresetDropdown)
 *   - Pagination, matched fields, snippet
 * ──────────────────────────────────────────────────────────────────────── */

const AUDIO_SEARCH_HISTORY_KEY = "audio-search-history";
const AUDIO_SEARCH_SESSION_KEY = "audio-search-session";
const AUDIO_PAGE_SIZE = 20;

interface AudioSearchSession {
  q: string;
  managerId: string;
  dateFrom?: string;
  dateTo?: string;
  result: AudioSearchResponse | null;
  offset: number;
}

const loadAudioSession = (): AudioSearchSession | null => {
  try {
    const raw = sessionStorage.getItem(AUDIO_SEARCH_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};
const saveAudioSession = (s: AudioSearchSession) => {
  try {
    sessionStorage.setItem(AUDIO_SEARCH_SESSION_KEY, JSON.stringify(s));
  } catch {}
};
const clearAudioSession = () => {
  try {
    sessionStorage.removeItem(AUDIO_SEARCH_SESSION_KEY);
  } catch {}
};

const loadAudioHistory = (): string[] => {
  try {
    const raw = localStorage.getItem(AUDIO_SEARCH_HISTORY_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};
const saveAudioHistory = (list: string[]) => {
  try {
    localStorage.setItem(
      AUDIO_SEARCH_HISTORY_KEY,
      JSON.stringify(list.slice(0, 10))
    );
  } catch {}
};

const AUDIO_EXAMPLES = [
  "Madina Abdullaeva",
  "Yangi hayot onlayn kursi",
  "Navoiy",
  "hech qiziqish yo'qligini bildirdi",
];

const AudioSearchPanel: React.FC = () => {
  const cached = loadAudioSession();
  const [q, setQ] = useState(cached?.q || "");
  const [managerId, setManagerId] = useState<string>(cached?.managerId || "");
  const [range, setRange] = useState<DateRange | undefined>(() => {
    if (cached?.dateFrom && cached?.dateTo) {
      return {
        from: new Date(cached.dateFrom),
        to: new Date(cached.dateTo),
      };
    }
    // Audio qidiruv uchun default — sana yo'q (hamma vaqt)
    return undefined;
  });
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [result, setResult] = useState<AudioSearchResponse | null>(
    cached?.result || null
  );
  const [offset, setOffset] = useState<number>(cached?.offset || 0);
  const [history, setHistory] = useState<string[]>(() => loadAudioHistory());
  const [suggestOpen, setSuggestOpen] = useState(false);

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const searchBarRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Menejerlar (filter dropdown uchun)
  const { data: managers = [] } = useQuery({
    queryKey: ["managers-list-for-search"],
    queryFn: () => managersService.getAll(),
    staleTime: 5 * 60 * 1000,
  });

  // Calendar tashqariga bosish bilan yopish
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

  // Suggest dropdown — tashqariga bosilganda yopiladi
  useEffect(() => {
    if (!suggestOpen) return;
    const handler = (e: MouseEvent) => {
      if (
        searchBarRef.current &&
        !searchBarRef.current.contains(e.target as Node)
      ) {
        setSuggestOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [suggestOpen]);

  // Tarix + misollarni dropdown uchun yig'ish
  const filteredSuggestions = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const items: Array<{ text: string; isHistory: boolean }> = [];
    for (const h of history) {
      if (!ql || h.toLowerCase().includes(ql)) items.push({ text: h, isHistory: true });
    }
    const hs = new Set(history.map((h) => h.toLowerCase()));
    for (const ex of AUDIO_EXAMPLES) {
      if (hs.has(ex.toLowerCase())) continue;
      if (!ql || ex.toLowerCase().includes(ql)) items.push({ text: ex, isHistory: false });
    }
    return items;
  }, [q, history]);

  const pushToHistory = (text: string) => {
    const v = text.trim();
    if (!v) return;
    const next = [v, ...history.filter((h) => h.toLowerCase() !== v.toLowerCase())].slice(0, 10);
    setHistory(next);
    saveAudioHistory(next);
  };
  const removeFromHistory = (text: string) => {
    const next = history.filter((h) => h !== text);
    setHistory(next);
    saveAudioHistory(next);
  };
  const clearAllHistory = () => {
    setHistory([]);
    saveAudioHistory([]);
  };

  const buildParams = (nextOffset: number) => {
    const trimmed = q.trim();
    // Auto-detect — agar matn telefonga o'xshasa, phone'ga yuboramiz
    const isPhone = /^[+\d][\d\s\-()+]{4,}$/.test(trimmed);
    return {
      ...(isPhone ? { phone: trimmed } : { q: trimmed }),
      managerId: managerId || undefined,
      from: range?.from ? toLocalDateStr(range.from) : undefined,
      to: range?.to ? toLocalDateStr(range.to) : undefined,
      limit: AUDIO_PAGE_SIZE,
      offset: nextOffset,
    };
  };

  const mut = useMutation({
    mutationFn: (nextOffset: number) => searchService.audioSearch(buildParams(nextOffset)),
    onSuccess: (data) => {
      setResult(data);
      saveAudioSession({
        q,
        managerId,
        dateFrom: range?.from?.toISOString(),
        dateTo: range?.to?.toISOString(),
        result: data,
        offset: data.offset,
      });
    },
  });

  const submit = (resetOffset = true) => {
    if (q.trim().length === 0 && !managerId && !range?.from) {
      // Hech narsa berilmagan
      return;
    }
    const nextOffset = resetOffset ? 0 : offset;
    setOffset(nextOffset);
    pushToHistory(q);
    setSuggestOpen(false);
    mut.mutate(nextOffset);
  };

  const goToPage = (nextOffset: number) => {
    setOffset(nextOffset);
    mut.mutate(nextOffset);
  };

  const rangeLabel = (): string => {
    if (!range?.from) return "Hamma vaqt";
    if (!range.to) return formatUzDate(range.from);
    return `${formatUzDate(range.from)} — ${formatUzDate(range.to)}`;
  };

  const clearAll = () => {
    setQ("");
    setManagerId("");
    setRange(undefined);
    setResult(null);
    setOffset(0);
    clearAudioSession();
  };

  // Filter presetlar — saqlangan filter set'lari
  const currentCriteria: FilterPresetCriteria = useMemo(
    () => ({
      managerIds: managerId ? [managerId] : [],
      dateFrom: range?.from ? toLocalDateStr(range.from) : undefined,
      dateTo: range?.to ? toLocalDateStr(range.to) : undefined,
      q,
    }),
    [managerId, range, q]
  );
  const applyPreset = (criteria: FilterPresetCriteria) => {
    if (criteria.managerIds && criteria.managerIds.length > 0) {
      setManagerId(criteria.managerIds[0]);
    } else {
      setManagerId("");
    }
    if (criteria.dateFrom && criteria.dateTo) {
      setRange({
        from: new Date(criteria.dateFrom),
        to: new Date(criteria.dateTo),
      });
    } else {
      setRange(undefined);
    }
    if (typeof criteria.q === "string") setQ(criteria.q);
  };
  const hasFiltersApplied = Boolean(managerId || range?.from || q);

  const totalPages = result
    ? Math.max(1, Math.ceil(result.total / AUDIO_PAGE_SIZE))
    : 0;
  const currentPage = result
    ? Math.floor(result.offset / AUDIO_PAGE_SIZE) + 1
    : 0;

  return (
    <>
      {/* ── Search bar + filterlar ──────────────── */}
      <div
        ref={searchBarRef}
        className="relative rounded-2xl border p-2 flex items-center gap-2 mb-4 flex-wrap"
        style={{
          backgroundColor: "transparent",
          borderColor: "var(--color-border)",
        }}
      >
        <div className="flex-1 min-w-[240px] relative flex items-center">
          <Search
            size={18}
            className="absolute left-3"
            style={{ color: "var(--text-secondary)" }}
          />
          <input
            ref={inputRef}
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setSuggestOpen(true);
            }}
            onFocus={() => setSuggestOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                setSuggestOpen(false);
                submit(true);
              } else if (e.key === "Escape") {
                setSuggestOpen(false);
              }
            }}
            placeholder="Telefon raqami yoki ism / kurs / viloyat / ibora..."
            className="w-full pl-10 pr-9 py-2.5 bg-transparent focus:outline-none text-sm"
            style={{ color: "var(--text-primary)" }}
          />
          {q && (
            <button
              onClick={() => {
                setQ("");
                inputRef.current?.focus();
              }}
              className="absolute right-2 w-6 h-6 rounded-full flex items-center justify-center transition-all hover:opacity-80"
              style={{
                backgroundColor: "var(--color-bg)",
                color: "var(--text-secondary)",
              }}
              title="Tozalash"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Sotuvchi tanlash */}
        <select
          value={managerId}
          onChange={(e) => setManagerId(e.target.value)}
          className="px-3 py-2 rounded-xl border text-sm font-medium cursor-pointer max-w-[200px]"
          style={{
            backgroundColor: "var(--color-bg)",
            borderColor: "var(--color-border)",
            color: "var(--text-primary)",
          }}
          data-nofocus
        >
          <option value="">Barcha sotuvchilar</option>
          {managers.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>

        {/* Calendar */}
        <div className="relative" ref={popoverRef}>
          <button
            onClick={() => setCalendarOpen((v) => !v)}
            className="flex items-center gap-2 px-3 py-2 rounded-xl border text-sm font-medium transition-all"
            style={{
              backgroundColor: "var(--color-bg)",
              borderColor: "var(--color-border)",
              color: "var(--text-primary)",
            }}
          >
            <CalendarIcon size={15} />
            <span className="hidden sm:inline">{rangeLabel()}</span>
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
                  onClick={() => setRange(undefined)}
                  className="text-xs font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Tozalash
                </button>
                <button
                  onClick={() => setCalendarOpen(false)}
                  className="px-4 py-1.5 rounded-lg text-sm font-semibold"
                  style={{ backgroundColor: "#3b5ef5", color: "#fff" }}
                >
                  Qo'llash
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Saqlangan filtr preseti (EDIT-005) */}
        <FilterPresetDropdown
          pageContext="audio"
          currentCriteria={currentCriteria}
          onApply={applyPreset}
          hasFiltersApplied={hasFiltersApplied}
        />

        <button
          onClick={() => submit(true)}
          disabled={mut.isPending}
          className="px-5 py-2.5 rounded-xl font-medium disabled:opacity-50 transition-all"
          style={{ backgroundColor: "#3b5ef5", color: "#fff" }}
        >
          {mut.isPending ? "Qidirilmoqda..." : "Qidirish"}
        </button>

        {(q || managerId || range?.from || result) && (
          <button
            onClick={clearAll}
            className="px-3 py-2 rounded-xl text-sm font-medium border transition-all"
            style={{
              borderColor: "var(--color-border)",
              color: "var(--text-secondary)",
            }}
            title="Hammasini tozalash"
          >
            <X size={14} />
          </button>
        )}

        {/* ── Suggest dropdown ─────── */}
        {suggestOpen && filteredSuggestions.length > 0 && (
          <div
            className="absolute left-0 right-0 top-full mt-2 z-40 rounded-2xl shadow-2xl border overflow-hidden"
            style={{
              backgroundColor: "var(--color-card-bg)",
              borderColor: "var(--color-border)",
            }}
          >
            {filteredSuggestions.map((item) => (
              <div
                key={`${item.isHistory ? "h" : "e"}-${item.text}`}
                className="group w-full flex items-center gap-2 pl-4 pr-2 py-2.5 text-sm transition-colors hover:bg-white/5"
              >
                <button
                  onClick={() => {
                    setQ(item.text);
                    setSuggestOpen(false);
                    inputRef.current?.focus();
                  }}
                  className="flex-1 flex items-center gap-3 text-left min-w-0"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {item.isHistory ? (
                    <HistoryIcon size={14} className="flex-shrink-0" />
                  ) : (
                    <Search size={14} className="flex-shrink-0" />
                  )}
                  <span className="truncate">{item.text}</span>
                </button>
                {item.isHistory && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      removeFromHistory(item.text);
                    }}
                    onMouseDown={(e) => e.preventDefault()}
                    className="flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center transition-all hover:bg-white/10"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            ))}
            {history.length > 0 && (
              <div
                className="flex items-center justify-between border-t px-4 py-2"
                style={{ borderColor: "var(--color-border)" }}
              >
                <span
                  className="text-[10px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-secondary)", opacity: 0.7 }}
                >
                  Qidiruv tarixi
                </span>
                <button
                  onClick={clearAllHistory}
                  className="text-xs font-medium hover:underline"
                  style={{ color: "#ef4444" }}
                >
                  Hammasini tozalash
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Aktiv filtrlarni ko'rsatish ──────── */}
      {hasFiltersApplied && (
        <div className="flex items-center gap-2 mb-4 flex-wrap text-xs">
          <FilterIcon size={12} style={{ color: "var(--text-secondary)" }} />
          {q && (
            <span
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full"
              style={{ backgroundColor: "rgba(59,94,245,0.1)", color: "#3b5ef5" }}
            >
              {/^[+\d][\d\s\-()+]{4,}$/.test(q.trim()) ? (
                <PhoneCall size={11} />
              ) : (
                <Search size={11} />
              )}
              {q}
            </span>
          )}
          {managerId && (
            <span
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full"
              style={{ backgroundColor: "rgba(34,197,94,0.1)", color: "#22c55e" }}
            >
              <User size={11} />
              {managers.find((m) => m.id === managerId)?.name || managerId}
            </span>
          )}
          {range?.from && (
            <span
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full"
              style={{ backgroundColor: "rgba(245,158,11,0.1)", color: "#f59e0b" }}
            >
              <CalendarIcon size={11} />
              {rangeLabel()}
            </span>
          )}
        </div>
      )}

      {/* ── Loading ──── */}
      {mut.isPending && (
        <div
          className="rounded-2xl border p-8 text-center"
          style={{
            backgroundColor: "var(--color-card-bg)",
            borderColor: "var(--color-border)",
          }}
        >
          <Search
            size={24}
            className="mx-auto mb-2 animate-pulse"
            style={{ color: "#3b5ef5" }}
          />
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            Audiolar topilmoqda...
          </p>
        </div>
      )}

      {/* ── Bo'sh holat (search natijaga umuman murojaat qilmagan) ──── */}
      {!mut.isPending && !result && (
        <div
          className="rounded-2xl border p-8 text-center"
          style={{
            backgroundColor: "var(--color-card-bg)",
            borderColor: "var(--color-border)",
          }}
        >
          <Headphones
            size={32}
            className="mx-auto mb-2"
            style={{ color: "var(--text-secondary)", opacity: 0.6 }}
          />
          <p className="text-sm mb-3" style={{ color: "var(--text-secondary)" }}>
            Telefon raqami yoki kalit so'z bilan audiolardan qidirish boshlang.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {AUDIO_EXAMPLES.map((ex) => (
              <button
                key={ex}
                onClick={() => {
                  setQ(ex);
                  setTimeout(() => submit(true), 0);
                }}
                className="text-xs px-3 py-1.5 rounded-full border"
                style={{
                  borderColor: "var(--color-border)",
                  color: "var(--text-secondary)",
                  backgroundColor: "var(--color-bg)",
                }}
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Natijalar ──── */}
      {!mut.isPending && result && (
        <div>
          {/* Topilgan soni + Pagination top */}
          <div className="flex items-center justify-between mb-3 px-1 flex-wrap gap-2">
            <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
              {result.total > 0 ? (
                <>
                  Topildi: <strong style={{ color: "var(--text-primary)" }}>{result.total}</strong>{" "}
                  ta audio
                  {result.query.phoneNormalized && (
                    <>
                      {" "}
                      <span style={{ opacity: 0.7 }}>
                        (telefon: ...{result.query.phoneNormalized})
                      </span>
                    </>
                  )}
                </>
              ) : (
                <>Hech narsa topilmadi</>
              )}
            </p>
            {totalPages > 1 && (
              <div className="flex items-center gap-1 text-xs">
                <button
                  onClick={() => goToPage(Math.max(0, offset - AUDIO_PAGE_SIZE))}
                  disabled={offset <= 0 || mut.isPending}
                  className="p-1.5 rounded-lg border disabled:opacity-30"
                  style={{
                    borderColor: "var(--color-border)",
                    color: "var(--text-primary)",
                  }}
                >
                  <ChevronLeft size={14} />
                </button>
                <span style={{ color: "var(--text-secondary)" }}>
                  {currentPage} / {totalPages}
                </span>
                <button
                  onClick={() => goToPage(offset + AUDIO_PAGE_SIZE)}
                  disabled={offset + AUDIO_PAGE_SIZE >= result.total || mut.isPending}
                  className="p-1.5 rounded-lg border disabled:opacity-30"
                  style={{
                    borderColor: "var(--color-border)",
                    color: "var(--text-primary)",
                  }}
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>

          {/* Kartochkalar */}
          {result.results.length === 0 ? (
            <div
              className="rounded-2xl border p-8 text-center"
              style={{
                backgroundColor: "var(--color-card-bg)",
                borderColor: "var(--color-border)",
              }}
            >
              <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                Filtr bo'yicha audiolar topilmadi. Filtrni kengaytirib ko'ring.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {result.results.map((r) => (
                <AudioSearchCard key={r.audioFileId} item={r} query={q} />
              ))}
            </div>
          )}

          {/* Pagination bottom */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-4 text-xs">
              <button
                onClick={() => goToPage(Math.max(0, offset - AUDIO_PAGE_SIZE))}
                disabled={offset <= 0 || mut.isPending}
                className="flex items-center gap-1 px-3 py-2 rounded-lg border disabled:opacity-30"
                style={{
                  borderColor: "var(--color-border)",
                  color: "var(--text-primary)",
                }}
              >
                <ChevronLeft size={14} />
                Oldingi
              </button>
              <span style={{ color: "var(--text-secondary)" }}>
                {currentPage} / {totalPages}
              </span>
              <button
                onClick={() => goToPage(offset + AUDIO_PAGE_SIZE)}
                disabled={offset + AUDIO_PAGE_SIZE >= result.total || mut.isPending}
                className="flex items-center gap-1 px-3 py-2 rounded-lg border disabled:opacity-30"
                style={{
                  borderColor: "var(--color-border)",
                  color: "var(--text-primary)",
                }}
              >
                Keyingi
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
};

// ── Bitta audio kartasi (qidiruv natijasi) ─────────────────────
const AudioSearchCard: React.FC<{
  item: AudioSearchResult;
  query: string;
}> = ({ item, query }) => {
  const dateStr = item.callDate
    ? new Date(item.callDate).toLocaleDateString("uz-UZ", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";
  const durationStr =
    item.duration && item.duration > 0
      ? `${Math.floor(item.duration / 60)}:${String(item.duration % 60).padStart(2, "0")}`
      : null;

  // Snippet'ni highlight qilish — qidiruv matni topilsa, bold
  const renderSnippet = (text: string | null) => {
    if (!text) return null;
    const q = query.trim();
    if (!q) return <span>{text}</span>;
    const idx = text.toLowerCase().indexOf(q.toLowerCase());
    if (idx < 0) return <span>{text}</span>;
    return (
      <span>
        {text.slice(0, idx)}
        <mark
          style={{
            backgroundColor: "rgba(245,158,11,0.3)",
            color: "var(--text-primary)",
            padding: "0 2px",
            borderRadius: 2,
          }}
        >
          {text.slice(idx, idx + q.length)}
        </mark>
        {text.slice(idx + q.length)}
      </span>
    );
  };

  // Score badge color
  const scoreColor =
    item.overallScore == null
      ? null
      : item.overallScore >= 80
      ? "#22c55e"
      : item.overallScore >= 60
      ? "#f59e0b"
      : "#ef4444";

  // Lead quality badge
  const qualityLabel: Record<string, { label: string; color: string }> = {
    issiq: { label: "Issiq", color: "#ef4444" },
    iliq: { label: "Iliq", color: "#f59e0b" },
    sovuq: { label: "Sovuq", color: "#3b82f6" },
  };
  const quality = item.leadQuality ? qualityLabel[item.leadQuality] : null;

  return (
    <Link
      to={`/audio/${item.audioFileId}`}
      className="block rounded-2xl border p-4 transition-all hover:shadow-md"
      style={{
        backgroundColor: "var(--color-card-bg)",
        borderColor: "var(--color-border)",
      }}
    >
      {/* Header — telefon, sotuvchi, sana */}
      <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
        <div className="flex items-center gap-3 min-w-0">
          {/* Sotuvchi rasmi */}
          {item.managerPhotoUrl ? (
            <img
              src={item.managerPhotoUrl}
              alt={item.managerName || ""}
              className="w-10 h-10 rounded-full object-cover flex-shrink-0"
            />
          ) : (
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
              style={{
                backgroundColor: "rgba(59,94,245,0.15)",
                color: "#3b5ef5",
              }}
            >
              <User size={18} />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className="font-semibold text-sm"
                style={{ color: "var(--text-primary)" }}
              >
                {item.clientName || item.clientPhone || "Nomalum mijoz"}
              </span>
              {item.clientName && item.clientPhone && (
                <span
                  className="text-xs"
                  style={{ color: "var(--text-secondary)" }}
                >
                  · {item.clientPhone}
                </span>
              )}
            </div>
            <div
              className="text-xs mt-0.5 flex items-center gap-2 flex-wrap"
              style={{ color: "var(--text-secondary)" }}
            >
              {item.managerName && <span>Menejer: {item.managerName}</span>}
              <span>· {dateStr}</span>
              {durationStr && (
                <span>
                  · <Headphones size={11} className="inline mr-0.5" /> {durationStr}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right side — score + quality + sale */}
        <div className="flex items-center gap-2 flex-wrap">
          {item.isSale && (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider"
              style={{
                backgroundColor: "rgba(34,197,94,0.15)",
                color: "#22c55e",
              }}
            >
              <Award size={10} /> Sotuv
            </span>
          )}
          {quality && (
            <span
              className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase"
              style={{
                backgroundColor: `${quality.color}22`,
                color: quality.color,
              }}
            >
              {quality.label}
            </span>
          )}
          {item.overallScore != null && scoreColor && (
            <span
              className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-bold"
              style={{
                backgroundColor: `${scoreColor}22`,
                color: scoreColor,
              }}
            >
              {item.overallScore}
            </span>
          )}
        </div>
      </div>

      {/* Snippet — agar mavjud bo'lsa */}
      {item.snippet && (
        <div
          className="rounded-lg p-3 mb-2 text-xs leading-relaxed"
          style={{
            backgroundColor: "var(--color-bg)",
            color: "var(--text-secondary)",
          }}
        >
          {renderSnippet(item.snippet)}
        </div>
      )}

      {/* Match qilgan field'lar (debug + UI ko'rsatkichi) */}
      {item.matchedFields.length > 0 && item.matchedFields[0] !== "unknown" && (
        <div className="flex items-center gap-1.5 flex-wrap">
          {item.matchedFields.map((f) => (
            <span
              key={f}
              className="text-[10px] px-2 py-0.5 rounded-full font-medium uppercase tracking-wider"
              style={{
                backgroundColor: "rgba(139,92,246,0.12)",
                color: "#8b5cf6",
              }}
            >
              {FIELD_LABELS[f] || f}
            </span>
          ))}
          {item.pipelineName && (
            <span
              className="text-[10px] px-2 py-0.5 rounded-full font-medium"
              style={{
                backgroundColor: "var(--color-bg)",
                color: "var(--text-secondary)",
              }}
            >
              {item.pipelineName}
            </span>
          )}
        </div>
      )}
    </Link>
  );
};

// Field nomlari uchun o'zbekcha label
const FIELD_LABELS: Record<string, string> = {
  transcription: "Transkripsiya",
  summary: "Xulosa",
  manager: "Sotuvchi",
  fileName: "Fayl",
  pipeline: "Voronka",
  source: "Manba",
  status: "Status",
  clientName: "Mijoz ismi",
  region: "Viloyat",
  phone: "Telefon",
  score: "Score",
};

// ─────────────────────────────────────────────────────────────────────────────
// EDIT-044 — "Avliyo qidiruv" panel
//
// Talab: "Avliyoni qanaqa qidirib topish mumkin" — eng yaxshi audiolarni qidiruv.
// Filter: matn (so'z), telefon raqami, sotuvchi bo'yicha + minimal score.
//
// Backend `/api/search/audio` endpoint'iga `minScore` query param qo'shildi.
// Bu panel mavjud `AudioSearchPanel`'ga o'xshash, lekin:
//   - minScore slider (default 80 — "a'lo" daraja)
//   - sort=score-desc (eng yuqori score birinchi)
//   - Matn / telefon yo'q bo'lsa ham minScore filter bilan ishlaydi
// ─────────────────────────────────────────────────────────────────────────────
const BEST_CALLS_SESSION_KEY = "best-calls-session";
const BEST_CALLS_PAGE_SIZE = 20;

interface BestCallsSession {
  q: string;
  managerId: string;
  minScore: number;
  dateFrom?: string;
  dateTo?: string;
  result: AudioSearchResponse | null;
  offset: number;
}

const loadBestSession = (): BestCallsSession | null => {
  try {
    const raw = sessionStorage.getItem(BEST_CALLS_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};
const saveBestSession = (s: BestCallsSession) => {
  try {
    sessionStorage.setItem(BEST_CALLS_SESSION_KEY, JSON.stringify(s));
  } catch {}
};
const clearBestSession = () => {
  try {
    sessionStorage.removeItem(BEST_CALLS_SESSION_KEY);
  } catch {}
};

const BestCallsPanel: React.FC = () => {
  const cached = loadBestSession();
  const [q, setQ] = useState(cached?.q || "");
  const [managerId, setManagerId] = useState<string>(cached?.managerId || "");
  const [minScore, setMinScore] = useState<number>(cached?.minScore ?? 80);
  const [range, setRange] = useState<DateRange | undefined>(() => {
    if (cached?.dateFrom && cached?.dateTo) {
      return {
        from: new Date(cached.dateFrom),
        to: new Date(cached.dateTo),
      };
    }
    return undefined;
  });
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [result, setResult] = useState<AudioSearchResponse | null>(
    cached?.result || null
  );
  const [offset, setOffset] = useState<number>(cached?.offset || 0);

  const popoverRef = useRef<HTMLDivElement | null>(null);

  // Menejerlar (filter dropdown uchun)
  const { data: managers = [] } = useQuery({
    queryKey: ["managers-list-for-search"],
    queryFn: () => managersService.getAll(),
    staleTime: 5 * 60 * 1000,
  });

  // Calendar tashqariga bosish bilan yopish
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

  const buildParams = (nextOffset: number) => {
    const trimmed = q.trim();
    const isPhone = /^[+\d][\d\s\-()+]{4,}$/.test(trimmed);
    return {
      ...(trimmed
        ? isPhone
          ? { phone: trimmed }
          : { q: trimmed }
        : {}),
      managerId: managerId || undefined,
      from: range?.from ? toLocalDateStr(range.from) : undefined,
      to: range?.to ? toLocalDateStr(range.to) : undefined,
      minScore,
      sort: "score-desc" as const,
      limit: BEST_CALLS_PAGE_SIZE,
      offset: nextOffset,
    };
  };

  const mut = useMutation({
    mutationFn: (nextOffset: number) =>
      searchService.audioSearch(buildParams(nextOffset)),
    onSuccess: (data) => {
      setResult(data);
      saveBestSession({
        q,
        managerId,
        minScore,
        dateFrom: range?.from?.toISOString(),
        dateTo: range?.to?.toISOString(),
        result: data,
        offset: data.offset,
      });
    },
  });

  const submit = (resetOffset = true) => {
    const nextOffset = resetOffset ? 0 : offset;
    setOffset(nextOffset);
    mut.mutate(nextOffset);
  };

  const goToPage = (nextOffset: number) => {
    setOffset(nextOffset);
    mut.mutate(nextOffset);
  };

  const rangeLabel = (): string => {
    if (!range?.from) return "Hamma vaqt";
    if (!range.to) return formatUzDate(range.from);
    return `${formatUzDate(range.from)} — ${formatUzDate(range.to)}`;
  };

  const clearAll = () => {
    setQ("");
    setManagerId("");
    setMinScore(80);
    setRange(undefined);
    setResult(null);
    setOffset(0);
    clearBestSession();
  };

  const totalPages = result
    ? Math.max(1, Math.ceil(result.total / BEST_CALLS_PAGE_SIZE))
    : 0;
  const currentPage = result
    ? Math.floor(result.offset / BEST_CALLS_PAGE_SIZE) + 1
    : 0;

  const scorePresetButtons: Array<{ label: string; value: number; color: string }> = [
    { label: "A'lo (80+)", value: 80, color: "#22c55e" },
    { label: "Yaxshi (60+)", value: 60, color: "#eab308" },
    { label: "Hammasi (0+)", value: 0, color: "#3b5ef5" },
  ];

  return (
    <>
      {/* ── Filter paneli ────────────────────────── */}
      <div
        className="rounded-2xl border p-3 mb-4"
        style={{
          borderColor: "rgba(234,179,8,0.3)",
          backgroundColor: "rgba(234,179,8,0.04)",
        }}
      >
        {/* MinScore slider */}
        <div className="mb-3">
          <div className="flex items-center justify-between mb-1.5 flex-wrap gap-2">
            <label
              className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5"
              style={{ color: "#eab308" }}
            >
              <Award size={12} />
              Minimal ball
            </label>
            <span
              className="text-base font-black font-mono"
              style={{ color: "#eab308" }}
            >
              {minScore}+
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={minScore}
            onChange={(e) => setMinScore(parseInt(e.target.value, 10))}
            className="w-full"
            style={{ accentColor: "#eab308" }}
          />
          <div className="flex items-center gap-1.5 mt-2 flex-wrap">
            {scorePresetButtons.map((b) => (
              <button
                key={b.value}
                onClick={() => setMinScore(b.value)}
                className="text-[10px] px-2 py-1 rounded-full font-semibold transition-all"
                style={{
                  backgroundColor: minScore === b.value ? b.color : `${b.color}15`,
                  color: minScore === b.value ? "#fff" : b.color,
                  border: `1px solid ${b.color}40`,
                }}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search bar + filterlar (q, manager, calendar) */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex-1 min-w-[200px] relative flex items-center">
            <Search
              size={18}
              className="absolute left-3"
              style={{ color: "var(--text-secondary)" }}
            />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") submit(true);
              }}
              placeholder="Telefon / mijoz / so'z (ixtiyoriy)..."
              className="w-full pl-10 pr-3 py-2.5 bg-transparent focus:outline-none text-sm rounded-xl border"
              style={{
                color: "var(--text-primary)",
                borderColor: "var(--color-border)",
                backgroundColor: "var(--color-bg)",
              }}
            />
          </div>

          <select
            value={managerId}
            onChange={(e) => setManagerId(e.target.value)}
            className="px-3 py-2 rounded-xl border text-sm font-medium cursor-pointer max-w-[200px]"
            style={{
              backgroundColor: "var(--color-bg)",
              borderColor: "var(--color-border)",
              color: "var(--text-primary)",
            }}
          >
            <option value="">Barcha sotuvchilar</option>
            {managers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>

          <div className="relative" ref={popoverRef}>
            <button
              onClick={() => setCalendarOpen((v) => !v)}
              className="flex items-center gap-2 px-3 py-2 rounded-xl border text-sm font-medium"
              style={{
                backgroundColor: "var(--color-bg)",
                borderColor: "var(--color-border)",
                color: "var(--text-primary)",
              }}
            >
              <CalendarIcon size={15} />
              <span className="hidden sm:inline">{rangeLabel()}</span>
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
                    onClick={() => setRange(undefined)}
                    className="text-xs font-medium"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Tozalash
                  </button>
                  <button
                    onClick={() => setCalendarOpen(false)}
                    className="px-4 py-1.5 rounded-lg text-sm font-semibold"
                    style={{ backgroundColor: "#eab308", color: "#1a1a1a" }}
                  >
                    Qo'llash
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            onClick={() => submit(true)}
            disabled={mut.isPending}
            className="px-5 py-2.5 rounded-xl font-medium disabled:opacity-50 transition-all"
            style={{ backgroundColor: "#eab308", color: "#1a1a1a" }}
          >
            {mut.isPending ? "Qidirilmoqda..." : "Topish"}
          </button>

          {(q || managerId || range?.from || result) && (
            <button
              onClick={clearAll}
              className="px-3 py-2 rounded-xl text-sm font-medium border"
              style={{
                borderColor: "var(--color-border)",
                color: "var(--text-secondary)",
              }}
              title="Hammasini tozalash"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* ── Loading ──── */}
      {mut.isPending && (
        <div
          className="rounded-2xl border p-8 text-center"
          style={{
            backgroundColor: "var(--color-card-bg)",
            borderColor: "var(--color-border)",
          }}
        >
          <Award
            size={24}
            className="mx-auto mb-2 animate-pulse"
            style={{ color: "#eab308" }}
          />
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            Eng yaxshi audiolar topilmoqda...
          </p>
        </div>
      )}

      {/* ── Bo'sh holat (hech qachon murojaat qilmagan) ──── */}
      {!mut.isPending && !result && (
        <div
          className="rounded-2xl border p-8 text-center"
          style={{
            backgroundColor: "var(--color-card-bg)",
            borderColor: "var(--color-border)",
          }}
        >
          <Award
            size={36}
            className="mx-auto mb-3"
            style={{ color: "#eab308", opacity: 0.5 }}
          />
          <p
            className="text-sm mb-1 font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            Avliyo darslari uchun eng yaxshi audiolarni toping
          </p>
          <p className="text-xs leading-relaxed mb-4 max-w-md mx-auto" style={{ color: "var(--text-secondary)" }}>
            Pastdagi ball chizig'idan kerakli minimum ballni tanlang va{" "}
            <strong style={{ color: "var(--text-primary)" }}>"Topish"</strong> tugmasini bosing.
            Yangi sotuvchilarni o'rgatish, top performer texnikalarini ko'rsatish uchun ideal.
          </p>
          <button
            onClick={() => submit(true)}
            className="text-sm px-4 py-2 rounded-xl font-semibold"
            style={{ backgroundColor: "#eab308", color: "#1a1a1a" }}
          >
            <Award size={14} className="inline mr-1" /> Eng yaxshilarni ko'rsat ({minScore}+)
          </button>
        </div>
      )}

      {/* ── Natijalar ──── */}
      {!mut.isPending && result && (
        <div>
          <div className="flex items-center justify-between mb-3 px-1 flex-wrap gap-2">
            <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
              {result.total > 0 ? (
                <>
                  Topildi:{" "}
                  <strong style={{ color: "var(--text-primary)" }}>
                    {result.total}
                  </strong>{" "}
                  ta audio (ball ≥ {minScore})
                </>
              ) : (
                <>
                  Hech narsa topilmadi (ball ≥ {minScore}) — minimal ballni
                  pasaytirib ko'ring
                </>
              )}
            </p>
            {totalPages > 1 && (
              <div className="flex items-center gap-1 text-xs">
                <button
                  onClick={() => goToPage(Math.max(0, offset - BEST_CALLS_PAGE_SIZE))}
                  disabled={offset <= 0 || mut.isPending}
                  className="p-1.5 rounded-lg border disabled:opacity-30"
                  style={{
                    borderColor: "var(--color-border)",
                    color: "var(--text-primary)",
                  }}
                >
                  <ChevronLeft size={14} />
                </button>
                <span style={{ color: "var(--text-secondary)" }}>
                  {currentPage} / {totalPages}
                </span>
                <button
                  onClick={() => goToPage(offset + BEST_CALLS_PAGE_SIZE)}
                  disabled={
                    offset + BEST_CALLS_PAGE_SIZE >= result.total || mut.isPending
                  }
                  className="p-1.5 rounded-lg border disabled:opacity-30"
                  style={{
                    borderColor: "var(--color-border)",
                    color: "var(--text-primary)",
                  }}
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>

          {result.results.length === 0 ? null : (
            <div className="space-y-3">
              {result.results.map((r) => (
                <AudioSearchCard key={r.audioFileId} item={r} query={q} />
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-4 text-xs">
              <button
                onClick={() => goToPage(Math.max(0, offset - BEST_CALLS_PAGE_SIZE))}
                disabled={offset <= 0 || mut.isPending}
                className="flex items-center gap-1 px-3 py-2 rounded-lg border disabled:opacity-30"
                style={{
                  borderColor: "var(--color-border)",
                  color: "var(--text-primary)",
                }}
              >
                <ChevronLeft size={14} />
                Oldingi
              </button>
              <span style={{ color: "var(--text-secondary)" }}>
                {currentPage} / {totalPages}
              </span>
              <button
                onClick={() => goToPage(offset + BEST_CALLS_PAGE_SIZE)}
                disabled={
                  offset + BEST_CALLS_PAGE_SIZE >= result.total || mut.isPending
                }
                className="flex items-center gap-1 px-3 py-2 rounded-lg border disabled:opacity-30"
                style={{
                  borderColor: "var(--color-border)",
                  color: "var(--text-primary)",
                }}
              >
                Keyingi
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
};

export default SearchPage;
