import React, { useEffect, useState, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Play, Pause, Sparkles, MessageSquare, FileText, Headphones,
  ExternalLink, Clock, Hash,
} from "lucide-react";

// ── Tahlil sections (emoji-based) ─────────────────────────────────
interface Section {
  emoji: string;
  title: string;
  body: string;
}

const SECTION_META: Record<
  string,
  { color: string; bg: string; description: string }
> = {
  "📌": {
    color: "#06b6d4",
    bg: "rgba(6,182,212,0.10)",
    description: "Asosiy mavzu",
  },
  "🔭": {
    color: "#8b5cf6",
    bg: "rgba(139,92,246,0.10)",
    description: "Yo'nalishlar",
  },
  "🤖": {
    color: "#a855f7",
    bg: "rgba(168,85,247,0.10)",
    description: "AI haqida fikrlar",
  },
  "🌊": {
    color: "#0ea5e9",
    bg: "rgba(14,165,233,0.10)",
    description: "Ta'siri",
  },
  "🛠️": {
    color: "#f59e0b",
    bg: "rgba(245,158,11,0.10)",
    description: "Tajribalar",
  },
  "🎯": {
    color: "#22c55e",
    bg: "rgba(34,197,94,0.10)",
    description: "Strategiyalar",
  },
  "⭐": {
    color: "#eab308",
    bg: "rgba(234,179,8,0.12)",
    description: "Muhim joylar",
  },
  "🔗": {
    color: "#ec4899",
    bg: "rgba(236,72,153,0.10)",
    description: "Integratsiya",
  },
  "📚": {
    color: "#6366f1",
    bg: "rgba(99,102,241,0.10)",
    description: "Chuqur xulosa",
  },
  "💡": {
    color: "#facc15",
    bg: "rgba(250,204,21,0.12)",
    description: "Qisqa xulosa",
  },
};

const DEFAULT_META = { color: "#94a3b8", bg: "rgba(148,163,184,0.08)", description: "" };

function parseTahlil(md: string): { title: string; sections: Section[] } {
  // Birinchi # — title; har "## emoji ..." yangi section
  const lines = md.split("\n");
  let title = "Podcast tahlili";
  const sections: Section[] = [];
  let current: Section | null = null;

  for (const line of lines) {
    const titleMatch = line.match(/^#\s+(.*)/);
    const sectionMatch = line.match(/^##\s+(\S+)\s+(.*)/);
    if (titleMatch && !sectionMatch && sections.length === 0 && !current) {
      title = titleMatch[1].replace(/[🎙️🎙]/g, "").trim();
      continue;
    }
    if (sectionMatch) {
      if (current) sections.push(current);
      current = {
        emoji: sectionMatch[1],
        title: sectionMatch[2].trim(),
        body: "",
      };
      continue;
    }
    if (current) {
      current.body += line + "\n";
    }
  }
  if (current) sections.push(current);
  return { title, sections };
}

// Timestamp sek'ga aylantirish: "01:06:49" yoki "00:42:48" → seconds
function tsToSec(ts: string): number | null {
  const m = ts.match(/(\d{1,2}):(\d{2}):(\d{2})/);
  if (!m) return null;
  return parseInt(m[1]) * 3600 + parseInt(m[2]) * 60 + parseInt(m[3]);
}

// ── Transkripsiya parsing ─────────────────────────────────────────
interface TransLine {
  ts: string;
  tsSec: number;
  speaker: string;
  text: string;
}

function parseTranscript(md: string): TransLine[] {
  const out: TransLine[] = [];
  // **[00:00:01] Speaker:** text
  const re = /\*\*\[(\d{2}:\d{2}:\d{2})\]\s+([^:*]+):\*\*\s*([\s\S]*?)(?=\*\*\[\d{2}:\d{2}:\d{2}\]|$)/g;
  let m;
  while ((m = re.exec(md)) !== null) {
    const ts = m[1];
    const speaker = m[2].trim();
    const text = m[3].trim();
    out.push({ ts, tsSec: tsToSec(ts) || 0, speaker, text });
  }
  return out;
}

// Speaker → color/role
function speakerStyle(name: string): { bg: string; accent: string; align: "left" | "right" } {
  const isAkmal = /Akmal/i.test(name);
  if (isAkmal) {
    return { bg: "rgba(99,102,241,0.10)", accent: "#6366f1", align: "right" };
  }
  return { bg: "rgba(34,197,94,0.10)", accent: "#22c55e", align: "left" };
}

const formatTime = (sec: number): string => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

// ── Item parsing — bir bullet line'ni structured ko'rinishga o'gir ─
interface ParsedItem {
  kind: "quote" | "label" | "plain";
  label?: string;     // **Label:** dan keyingi qism
  speaker?: string;   // Quote uchun
  body: string;       // Asl matn (timestamp bilan)
  timestamps: string[]; // Bu item ichidagi vaqt belgilar
}

function parseItem(line: string): ParsedItem {
  const trimmed = line.replace(/^[\-\*]\s*/, "").trim();
  const timestamps = (trimmed.match(/\[\d{2}:\d{2}:\d{2}\]/g) || []).map((t) =>
    t.replace(/[\[\]]/g, "")
  );

  // Quote pattern: **Name:** "text" yoki **Name** (...): "text"
  const quoteMatch = trimmed.match(/^\*\*([^*]+?):\*\*\s*"?(.+?)"?$/s);
  if (quoteMatch && /["']/.test(trimmed)) {
    const speaker = quoteMatch[1].trim();
    const body = quoteMatch[2].trim();
    return { kind: "quote", speaker, body, timestamps };
  }

  // Label pattern: **Label:** body
  const labelMatch = trimmed.match(/^\*\*([^*:]+?):\*\*\s*(.+)$/s);
  if (labelMatch) {
    return {
      kind: "label",
      label: labelMatch[1].trim(),
      body: labelMatch[2].trim(),
      timestamps,
    };
  }

  return { kind: "plain", body: trimmed, timestamps };
}

// Body ni list itemlarga ajratadi (top-level "- " yoki "* " bullets)
function splitBullets(body: string): string[] {
  const lines = body.split("\n");
  const items: string[] = [];
  let current = "";
  for (const line of lines) {
    if (/^[\-\*]\s+/.test(line)) {
      if (current.trim()) items.push(current.trim());
      current = line;
    } else if (current && line.trim() && /^\s+/.test(line)) {
      // Continuation (indented sub-bullet) — append
      current += "\n" + line;
    } else {
      if (line.trim()) {
        if (current.trim()) items.push(current.trim());
        current = line;
      } else if (current.trim()) {
        items.push(current.trim());
        current = "";
      }
    }
  }
  if (current.trim()) items.push(current.trim());
  return items;
}

const TimestampBadge: React.FC<{ ts: string; color: string; onClick: (sec: number) => void }> = ({
  ts, color, onClick
}) => {
  const sec = tsToSec(ts);
  if (sec === null) return null;
  return (
    <button
      onClick={() => onClick(sec)}
      className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold transition-all hover:shadow-md hover:scale-105"
      style={{
        backgroundColor: `${color}20`,
        color,
        border: `1px solid ${color}50`,
      }}
      title="Audio shu joydan tinglash"
    >
      <Clock size={10} /> {ts}
    </button>
  );
};

// Inline matn: faqat **bold** va timestamps
const InlineRich: React.FC<{ text: string; color: string; onTsClick: (sec: number) => void }> = ({
  text, color, onTsClick
}) => {
  // **bold** lar ushlanadi, qolganlari plain
  const segs: React.ReactNode[] = [];
  let i = 0;
  // Combined regex: **bold** or [TS]
  const re = /\*\*([^*]+?)\*\*|\[(\d{2}:\d{2}:\d{2})\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > i) segs.push(text.slice(i, m.index));
    if (m[1]) segs.push(<strong key={m.index} className="font-bold" style={{ color }}>{m[1]}</strong>);
    else if (m[2]) segs.push(<TimestampBadge key={m.index} ts={m[2]} color={color} onClick={onTsClick} />);
    i = m.index + m[0].length;
  }
  if (i < text.length) segs.push(text.slice(i));
  return <>{segs.map((s, i) => <React.Fragment key={i}>{s}</React.Fragment>)}</>;
};

// Item card — strukturali ko'rinish (quote, label, plain)
const ItemCard: React.FC<{
  item: ParsedItem;
  color: string;
  bg: string;
  onTsClick: (sec: number) => void;
  index: number;
}> = ({ item, color, bg, onTsClick, index }) => {
  if (item.kind === "quote") {
    // Quote card — speaker bilan
    const initial = item.speaker?.charAt(0).toUpperCase() || "?";
    // Body ichidagi quote belgilarini olib tashlash
    const cleanBody = item.body.replace(/^"|"$/g, "").replace(/\[\d{2}:\d{2}:\d{2}\]\s*$/, "").trim();
    return (
      <div
        className="relative rounded-xl p-3 sm:p-4 transition-all hover:shadow-md"
        style={{
          backgroundColor: bg,
          border: `1px solid ${color}30`,
        }}
      >
        {/* Big quote mark */}
        <div
          className="absolute top-1 left-2 text-3xl sm:text-4xl font-serif leading-none opacity-30 select-none"
          style={{ color }}
        >
          “
        </div>
        <div className="pl-6 sm:pl-7">
          <p className="italic text-sm leading-relaxed" style={{ color: "var(--text-primary)" }}>
            <InlineRich text={cleanBody} color={color} onTsClick={onTsClick} />
          </p>
          <div className="flex items-center gap-2 mt-2 sm:mt-3 flex-wrap">
            <div className="flex items-center gap-1.5">
              <span
                className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold"
                style={{ backgroundColor: `${color}30`, color, border: `1px solid ${color}` }}
              >
                {initial}
              </span>
              <span className="text-xs font-bold" style={{ color }}>
                {item.speaker}
              </span>
            </div>
            {item.timestamps.map((ts) => (
              <TimestampBadge key={ts} ts={ts} color={color} onClick={onTsClick} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (item.kind === "label") {
    return (
      <div
        className="rounded-xl p-3 sm:p-4 transition-all hover:shadow-md"
        style={{
          backgroundColor: "var(--color-card-bg)",
          border: `1px solid ${color}30`,
        }}
      >
        <div className="flex items-start gap-3">
          {/* Number badge */}
          <span
            className="shrink-0 w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold"
            style={{ backgroundColor: bg, color, border: `1px solid ${color}40` }}
          >
            {index + 1}
          </span>
          <div className="flex-1 min-w-0">
            <h4 className="text-sm font-bold mb-1" style={{ color }}>
              {item.label}
            </h4>
            <p className="text-[13px] sm:text-sm leading-relaxed" style={{ color: "var(--text-primary)" }}>
              <InlineRich text={item.body} color={color} onTsClick={onTsClick} />
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="rounded-xl px-3 sm:px-4 py-2.5 transition-all"
      style={{
        backgroundColor: "var(--color-card-bg)",
        border: `1px solid ${color}25`,
      }}
    >
      <div className="flex items-start gap-2">
        <span className="shrink-0 mt-1.5 w-1.5 h-1.5 rounded-full" style={{ backgroundColor: color }} />
        <p className="text-[13px] sm:text-sm leading-relaxed flex-1" style={{ color: "var(--text-primary)" }}>
          <InlineRich text={item.body} color={color} onTsClick={onTsClick} />
        </p>
      </div>
    </div>
  );
};

// Section card — tarkibni tahlil qilib mos card-grid ko'rinishini tanlaydi
const SectionCard: React.FC<{
  section: Section;
  onTimestampClick: (sec: number) => void;
}> = ({ section, onTimestampClick }) => {
  const meta = SECTION_META[section.emoji] || DEFAULT_META;
  const items = splitBullets(section.body).map(parseItem);
  const hasItems = items.length > 0;
  // Paragraph-only (xulosa) — md render
  const isProse = !hasItems && section.body.trim().length > 0;

  // Long text section — eng pastdagi xulosa, alohida ko'rinish
  const isSummary = section.emoji === "💡" || section.emoji === "📚";

  // Grid: quote / label items 1 col, plain items 2 cols on sm+
  const allQuotes = items.every((i) => i.kind === "quote");
  const allLabel = items.every((i) => i.kind === "label");
  const gridClass =
    allQuotes
      ? "grid grid-cols-1 gap-3"
      : allLabel
      ? "grid grid-cols-1 sm:grid-cols-2 gap-3"
      : items.length > 4
      ? "grid grid-cols-1 sm:grid-cols-2 gap-3"
      : "space-y-3";

  return (
    <div
      className="rounded-2xl border overflow-hidden transition-all"
      style={{
        backgroundColor: "var(--color-card-bg)",
        borderColor: "var(--color-border)",
        boxShadow: `0 4px 20px -10px ${meta.color}30`,
      }}
    >
      {/* Header bar with gradient accent */}
      <div
        className="flex items-center gap-3 px-4 sm:px-5 py-3.5 border-b"
        style={{
          background: `linear-gradient(135deg, ${meta.bg}, transparent)`,
          borderColor: "var(--color-border)",
        }}
      >
        <div
          className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center text-2xl shrink-0"
          style={{
            backgroundColor: meta.bg,
            border: `1px solid ${meta.color}40`,
          }}
        >
          {section.emoji}
        </div>
        <div className="flex-1 min-w-0">
          <h3
            className="text-sm sm:text-base font-bold leading-tight"
            style={{ color: meta.color }}
          >
            {section.title}
          </h3>
          {meta.description && (
            <p className="text-[10px] sm:text-xs" style={{ color: "var(--text-secondary)" }}>
              {meta.description} {hasItems && `· ${items.length} ta`}
            </p>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="px-3 sm:px-4 py-3 sm:py-4">
        {hasItems ? (
          <div className={gridClass}>
            {items.map((item, i) => (
              <ItemCard
                key={i}
                item={item}
                color={meta.color}
                bg={meta.bg}
                onTsClick={onTimestampClick}
                index={i}
              />
            ))}
          </div>
        ) : isProse ? (
          <div
            className={
              isSummary
                ? "rounded-xl p-3 sm:p-4 text-[13px] sm:text-sm leading-relaxed space-y-3"
                : "podcast-md text-sm leading-relaxed space-y-3"
            }
            style={{
              backgroundColor: isSummary ? meta.bg : "transparent",
              border: isSummary ? `1px solid ${meta.color}30` : "none",
              color: "var(--text-primary)",
            }}
          >
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                p: ({ children }) => <p className="my-2 leading-relaxed">{renderTimestamps(children, onTimestampClick, meta.color)}</p>,
                strong: ({ children }) => (
                  <strong className="font-bold" style={{ color: meta.color }}>
                    {children}
                  </strong>
                ),
                em: ({ children }) => <em className="italic">{children}</em>,
              }}
            >
              {section.body}
            </ReactMarkdown>
          </div>
        ) : null}
      </div>
    </div>
  );
};

// `[01:06:49]` ko'rinishidagi timestamp'larni clickable badge qiladi
function renderTimestamps(
  children: React.ReactNode,
  onClick: (sec: number) => void,
  color: string
): React.ReactNode {
  return React.Children.map(children, (child) => {
    if (typeof child !== "string") return child;
    const parts = child.split(/(\[\d{2}:\d{2}:\d{2}\])/g);
    return parts.map((part, i) => {
      const m = part.match(/\[(\d{2}:\d{2}:\d{2})\]/);
      if (!m) return part;
      const sec = tsToSec(m[1]);
      if (sec === null) return part;
      return (
        <button
          key={i}
          onClick={() => onClick(sec)}
          className="inline-flex items-center gap-0.5 mx-0.5 px-1.5 py-0.5 rounded text-[11px] font-mono font-semibold transition-all hover:shadow-md"
          style={{
            backgroundColor: `${color}1f`,
            color,
            border: `1px solid ${color}40`,
          }}
        >
          <Clock size={9} /> {m[1]}
        </button>
      );
    });
  });
}

// ── Transcript bubbles ─────────────────────────────────────────────
const TranscriptBubble: React.FC<{
  line: TransLine;
  active: boolean;
  onClick: () => void;
}> = ({ line, active, onClick }) => {
  const style = speakerStyle(line.speaker);
  return (
    <div
      className={`flex gap-2 sm:gap-3 ${
        style.align === "right" ? "flex-row-reverse" : ""
      }`}
    >
      {/* Avatar */}
      <div
        className="shrink-0 w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-xs font-bold"
        style={{
          backgroundColor: `${style.accent}25`,
          color: style.accent,
          border: `2px solid ${style.accent}50`,
        }}
        title={line.speaker}
      >
        {line.speaker.charAt(0).toUpperCase()}
      </div>

      {/* Bubble */}
      <div
        className={`flex-1 min-w-0 ${
          style.align === "right" ? "flex flex-col items-end" : ""
        }`}
      >
        <div
          className={`flex items-center gap-2 mb-1 text-[11px] ${
            style.align === "right" ? "flex-row-reverse" : ""
          }`}
        >
          <span className="font-bold" style={{ color: style.accent }}>
            {line.speaker}
          </span>
          <button
            onClick={onClick}
            className="font-mono px-1.5 py-0.5 rounded transition-colors hover:opacity-100 opacity-70"
            style={{
              backgroundColor: `${style.accent}15`,
              color: style.accent,
            }}
          >
            {line.ts}
          </button>
        </div>
        <div
          className="rounded-2xl px-3 py-2 sm:px-4 sm:py-2.5 text-[13px] sm:text-sm leading-relaxed transition-all cursor-pointer"
          style={{
            backgroundColor: active ? `${style.accent}25` : style.bg,
            border: `1px solid ${active ? style.accent : "transparent"}`,
            color: "var(--text-primary)",
            maxWidth: "95%",
          }}
          onClick={onClick}
        >
          {line.text}
        </div>
      </div>
    </div>
  );
};

// ── Main page ──────────────────────────────────────────────────────
const PodcastPage: React.FC = () => {
  const [analysisMd, setAnalysisMd] = useState<string>("");
  const [transcriptMd, setTranscriptMd] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"analysis" | "transcript">("analysis");
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    Promise.all([
      fetch("/podcast/tahlil.md").then((r) => r.text()),
      fetch("/podcast/transkripsiya.md").then((r) => r.text()),
    ])
      .then(([a, t]) => {
        setAnalysisMd(a);
        setTranscriptMd(t);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const { title, sections } = parseTahlil(analysisMd);
  const transcript = parseTranscript(transcriptMd);

  // Active line — closest line to currentTime
  const activeIdx = (() => {
    if (transcript.length === 0) return -1;
    let idx = 0;
    for (let i = 0; i < transcript.length; i++) {
      if (transcript[i].tsSec <= currentTime) idx = i;
      else break;
    }
    return idx;
  })();

  // Auto-scroll to active line in transcript tab
  // Tab o'zgarishida DOM render bo'lishini kutish uchun kichik delay
  useEffect(() => {
    if (tab !== "transcript" || activeIdx < 0) return;
    const t = setTimeout(() => {
      const el = transcriptRef.current?.querySelector(`[data-idx="${activeIdx}"]`) as HTMLElement | null;
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
    return () => clearTimeout(t);
  }, [activeIdx, tab]);

  const seek = (sec: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = sec;
      audioRef.current.play();
      setIsPlaying(true);
    }
  };

  // Tahlildan timestamp bossa — transkripsiya tab'iga o'tib, audio'ni boshlaydi
  // va auto-scroll qiladi (activeIdx auto effekt bilan).
  const seekFromAnalysis = (sec: number) => {
    seek(sec);
    setTab("transcript");
  };
  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) audioRef.current.pause();
    else audioRef.current.play();
    setIsPlaying(!isPlaying);
  };

  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className="min-h-screen" style={{ backgroundColor: "var(--color-bg)" }}>
      {/* Top header */}
      <header
        className="sticky top-0 z-30 backdrop-blur border-b"
        style={{
          backgroundColor: "rgba(10, 10, 20, 0.85)",
          borderColor: "var(--color-border)",
        }}
      >
        <div className="max-w-5xl mx-auto px-3 sm:px-4 md:px-6 h-14 sm:h-16 flex items-center gap-3">
          <div
            className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: "linear-gradient(135deg, #6366f1, #a855f7)" }}
          >
            <Headphones size={18} className="text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <h1
              className="text-sm sm:text-base font-bold truncate"
              style={{ color: "var(--text-primary)" }}
            >
              {title || "Podcast"}
            </h1>
            <p className="text-[10px] sm:text-xs" style={{ color: "var(--text-secondary)" }}>
              AI tahlili · Transkripsiya · Audio
            </p>
          </div>
          <a
            href="https://www.youtube.com/live/YFjVMuVM4aI"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg transition-colors"
            style={{
              backgroundColor: "rgba(239,68,68,0.15)",
              color: "#ef4444",
            }}
          >
            <ExternalLink size={12} />
            YouTube
          </a>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-3 sm:px-4 md:px-6 py-4 sm:py-6 space-y-4 sm:space-y-6 pb-32">
        {/* Audio player card */}
        <div
          className="rounded-2xl border p-3 sm:p-4 sticky top-14 sm:top-16 z-20"
          style={{
            backgroundColor: "var(--color-card-bg)",
            borderColor: "var(--color-border)",
            backdropFilter: "blur(8px)",
          }}
        >
          <audio
            ref={audioRef}
            src="/podcast/audio.mp3"
            preload="metadata"
            onTimeUpdate={() => setCurrentTime(audioRef.current?.currentTime || 0)}
            onLoadedMetadata={() => setDuration(audioRef.current?.duration || 0)}
            onEnded={() => setIsPlaying(false)}
          />
          <div className="flex items-center gap-3">
            <button
              onClick={togglePlay}
              className="shrink-0 w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center transition-transform hover:scale-105"
              style={{
                background: "linear-gradient(135deg, #6366f1, #a855f7)",
              }}
              aria-label={isPlaying ? "Pause" : "Play"}
            >
              {isPlaying ? (
                <Pause size={18} className="text-white" />
              ) : (
                <Play size={18} className="text-white ml-0.5" />
              )}
            </button>

            {/* Progress */}
            <div className="flex-1 min-w-0">
              <div
                className="relative h-1.5 rounded-full cursor-pointer"
                style={{ backgroundColor: "var(--color-border)" }}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = e.clientX - rect.left;
                  const pct = x / rect.width;
                  if (audioRef.current) {
                    audioRef.current.currentTime = duration * pct;
                  }
                }}
              >
                <div
                  className="absolute left-0 top-0 h-full rounded-full"
                  style={{
                    width: `${progressPct}%`,
                    background: "linear-gradient(90deg, #6366f1, #a855f7)",
                  }}
                />
              </div>
              <div className="flex justify-between mt-1 text-[10px] sm:text-xs" style={{ color: "var(--text-secondary)" }}>
                <span className="font-mono">{formatTime(currentTime)}</span>
                <span className="font-mono">{formatTime(duration)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Tab switcher */}
        <div
          className="inline-flex items-center gap-1 p-1 rounded-xl border w-full sm:w-auto"
          style={{
            backgroundColor: "var(--color-card-bg)",
            borderColor: "var(--color-border)",
          }}
        >
          {([
            { key: "analysis" as const, icon: <Sparkles size={14} />, label: "AI Tahlili" },
            { key: "transcript" as const, icon: <MessageSquare size={14} />, label: "Transkripsiya" },
          ]).map((b) => {
            const active = tab === b.key;
            return (
              <button
                key={b.key}
                onClick={() => setTab(b.key)}
                className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all"
                style={{
                  background: active
                    ? "linear-gradient(135deg, #6366f1, #a855f7)"
                    : "transparent",
                  color: active ? "#fff" : "var(--text-secondary)",
                }}
              >
                {b.icon}
                {b.label}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="text-center py-12" style={{ color: "var(--text-secondary)" }}>
            Yuklanmoqda...
          </div>
        ) : tab === "analysis" ? (
          <div className="grid grid-cols-1 gap-3 sm:gap-4">
            {sections.map((s, i) => (
              <SectionCard key={i} section={s} onTimestampClick={seekFromAnalysis} />
            ))}
          </div>
        ) : (
          <div className="space-y-3" ref={transcriptRef}>
            <div
              className="flex items-center gap-2 text-xs px-3 py-2 rounded-lg"
              style={{
                backgroundColor: "rgba(99,102,241,0.08)",
                color: "var(--text-secondary)",
              }}
            >
              <Hash size={12} />
              {transcript.length} ta xabar · har bir vaqt belgisini bosib audio'ni tinglashingiz mumkin
            </div>
            {transcript.map((line, i) => (
              <div key={i} data-idx={i}>
                <TranscriptBubble
                  line={line}
                  active={i === activeIdx && isPlaying}
                  onClick={() => seek(line.tsSec)}
                />
              </div>
            ))}
          </div>
        )}

        <div
          className="flex items-center gap-2 text-xs justify-center py-4 mt-8"
          style={{ color: "var(--text-secondary)" }}
        >
          <FileText size={12} />
          Ma'lumotlar AI tahlili asosida tayyorlangan
        </div>
      </div>
    </div>
  );
};

export default PodcastPage;
