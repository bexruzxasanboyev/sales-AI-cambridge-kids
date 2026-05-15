import React, { useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, TrendingUp, ClipboardCheck, Headphones, GitBranch } from "lucide-react";
import { salesService } from "../../services/sales.service";
import SalesPage from "../sales/SalesPage";
import AuditPage from "../audit/AuditPage";
import AudioFilesPage from "../audio/AudioFilesPage";

type Tab = "sotuv" | "audit" | "audio";

const TAB_META: Record<Tab, { label: string; icon: React.ReactNode; accent: string }> = {
  sotuv: {
    label: "Sotuv",
    icon: <TrendingUp size={16} />,
    accent: "#22c55e",
  },
  audit: {
    label: "Audit",
    icon: <ClipboardCheck size={16} />,
    accent: "#3b82f6",
  },
  audio: {
    label: "Audio",
    icon: <Headphones size={16} />,
    accent: "#a855f7",
  },
};

const FunnelDetailPage: React.FC = () => {
  const { pipelineId: pipelineIdParam } = useParams<{ pipelineId: string }>();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("sotuv");

  const pipelineId = pipelineIdParam ? Number(pipelineIdParam) : null;

  const { data: pipelines } = useQuery({
    queryKey: ["pipelines-list"],
    queryFn: () => salesService.getPipelines(),
  });
  const pipeline = pipelines?.find((p) => p.id === pipelineId);

  if (!pipelineId || isNaN(pipelineId)) {
    return (
      <div className="text-center py-12 text-secondary">Voronka topilmadi</div>
    );
  }

  const accent = TAB_META[tab].accent;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div
        className="relative rounded-2xl px-4 sm:px-5 py-4 overflow-hidden"
        style={{
          background: `linear-gradient(135deg, ${accent}14, ${accent}03)`,
          border: `1px solid ${accent}26`,
        }}
      >
        <span
          className="absolute top-0 left-0 right-0 h-0.5"
          style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }}
        />
        <div className="flex items-center justify-between gap-3">
          <button
            onClick={() => navigate("/funnels")}
            className="flex items-center gap-1.5 text-sm font-medium hover:opacity-80 transition-opacity"
            style={{ color: "var(--text-secondary)" }}
          >
            <ArrowLeft size={16} />
            <span>Ortga</span>
          </button>
          <Link
            to="/funnels"
            className="text-xs font-semibold"
            style={{ color: "var(--text-secondary)" }}
          >
            Bosh sahifa / Voronkalar
          </Link>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <div
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center shrink-0"
            style={{
              background: `${accent}1f`,
              color: accent,
              border: `1px solid ${accent}40`,
            }}
          >
            <GitBranch size={28} />
          </div>
          <div className="min-w-0">
            <h1
              className="text-xl sm:text-2xl font-black truncate"
              style={{ color: "var(--text-primary)" }}
            >
              {pipeline?.name || `Voronka #${pipelineId}`}
            </h1>
            <p className="text-xs sm:text-sm" style={{ color: "var(--text-secondary)" }}>
              {pipeline?.dealCount != null ? `${pipeline.dealCount} ta deal` : "Voronka"} · ID: {pipelineId}
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 sm:gap-2 overflow-x-auto -mx-1 px-1 pb-1">
        {(Object.keys(TAB_META) as Tab[]).map((t) => {
          const meta = TAB_META[t];
          const active = tab === t;
          return (
            <button
              key={t}
              onClick={() => setTab(t)}
              className="flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap"
              style={{
                background: active ? `${meta.accent}` : `${meta.accent}10`,
                color: active ? "#fff" : meta.accent,
                border: `1px solid ${meta.accent}${active ? "" : "33"}`,
                boxShadow: active ? `0 4px 14px -6px ${meta.accent}66` : "none",
              }}
            >
              {meta.icon}
              {meta.label}
            </button>
          );
        })}
      </div>

      {/* Active tab content */}
      <div>
        {tab === "sotuv" && <SalesPage lockedPipelineId={pipelineId} />}
        {tab === "audit" && <AuditPage lockedPipelineId={pipelineId} />}
        {tab === "audio" && (
          <AudioFilesPage lockedPipelineName={pipeline?.name || null} />
        )}
      </div>
    </div>
  );
};

export default FunnelDetailPage;
