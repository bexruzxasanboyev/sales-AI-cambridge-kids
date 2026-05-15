// EDIT-039 — Lead Geo Suggestion Widget.
//
// LeadJourneyPage'da ko'rsatish uchun. Mijoz viloyatiga qarab kompaniya
// avtomatik ravishda "Ofisimizga keling" yoki "Onlayn taklif" tavsiyasini
// taqdim etadi.
//
// Mijoz Toshkent → kompaniya Toshkentda → "Ofisga keling"
// Mijoz Navoiy → kompaniya faqat Toshkentda → "Onlayn taklif"

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { MapPin, Building2, Globe, Phone, AlertCircle } from "lucide-react";
import { geoService } from "../services/geo.service";

interface Props {
  leadId: number | string;
}

const LeadGeoSuggestionWidget: React.FC<Props> = ({ leadId }) => {
  const leadIdNum = typeof leadId === "string" ? parseInt(leadId, 10) : leadId;

  const { data, isLoading, error } = useQuery({
    queryKey: ["lead-geo-suggestion", leadIdNum],
    queryFn: () => geoService.getLeadSuggestion(leadIdNum),
    enabled: Number.isFinite(leadIdNum),
  });

  if (isLoading) {
    return (
      <div className="bg-card border border-border rounded-xl p-4">
        <div className="text-xs text-secondary">Geo taklif yuklanmoqda…</div>
      </div>
    );
  }

  if (error || !data) {
    return null;
  }

  // Mijoz viloyati yo'q bo'lsa — boshqa rangda ko'rsat
  if (!data.clientRegion) {
    return (
      <div className="bg-card border border-warning/30 rounded-xl p-4">
        <div className="flex items-center gap-2 mb-2">
          <AlertCircle size={16} className="text-warning" />
          <h3 className="text-sm font-semibold text-warning">
            Mijoz viloyati aniqlanmagan
          </h3>
        </div>
        <p className="text-xs text-secondary">{data.message}</p>
      </div>
    );
  }

  const isOffice = data.suggestion === "office_visit";
  const isOnline = data.suggestion === "online_only";

  return (
    <div
      className={`bg-card border rounded-xl p-4 ${
        isOffice
          ? "border-success/30"
          : isOnline
            ? "border-info/30"
            : "border-warning/30"
      }`}
    >
      <div className="flex items-center gap-2 mb-3">
        <MapPin
          size={16}
          className={
            isOffice
              ? "text-success"
              : isOnline
                ? "text-info"
                : "text-warning"
          }
        />
        <h3 className="text-sm font-semibold text-white">
          Mijoz Geo Taklif —{" "}
          <span
            className={
              isOffice
                ? "text-success"
                : isOnline
                  ? "text-info"
                  : "text-warning"
            }
          >
            {data.clientRegion}
          </span>
        </h3>
      </div>

      <div className="space-y-2">
        <div className="bg-primary/30 rounded-lg p-3">
          <div className="text-xs text-secondary mb-1 flex items-center gap-1">
            {isOffice ? (
              <>
                <Building2 size={12} />
                Tavsiya: Ofisga taklif qiling
              </>
            ) : isOnline ? (
              <>
                <Globe size={12} />
                Tavsiya: Onlayn taklif qiling
              </>
            ) : (
              <>
                <Globe size={12} />
                Tavsiya: Onlayn yoki ofis tanlovi
              </>
            )}
          </div>
          <div className="text-sm text-white">{data.message}</div>
        </div>

        {data.matchedOffice && (
          <div className="bg-primary/20 rounded-lg p-3 space-y-1">
            <div className="text-xs uppercase tracking-wide text-secondary">
              Mos ofis
            </div>
            <div className="text-sm text-white font-medium">
              {data.matchedOffice.region}
            </div>
            {data.matchedOffice.address && (
              <div className="text-xs text-white flex items-center gap-1">
                <Building2 size={11} className="text-secondary" />
                {data.matchedOffice.address}
              </div>
            )}
            {data.matchedOffice.contact && (
              <div className="text-xs text-white flex items-center gap-1">
                <Phone size={11} className="text-secondary" />
                {data.matchedOffice.contact}
              </div>
            )}
            {data.matchedOffice.note && (
              <div className="text-xs text-secondary italic">
                {data.matchedOffice.note}
              </div>
            )}
          </div>
        )}

        {data.clientName && (
          <div className="text-xs text-secondary">
            Mijoz: <span className="text-white">{data.clientName}</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default LeadGeoSuggestionWidget;
