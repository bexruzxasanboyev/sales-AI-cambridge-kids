import api from "./api";
import {
  ApiResponse,
  ConversationSearchResult,
  AudioSearchResponse,
} from "../types";

export interface SearchParams {
  dateFrom?: string; // "YYYY-MM-DD" Tashkent local
  dateTo?: string;
  days?: number;
  limit?: number;
}

// EDIT-029 + EDIT-030 + EDIT-044 — Audio Search filters
export interface AudioSearchParams {
  q?: string; // matn (auto-detect: telefon bo'lsa phone'ga konvertatsiya bo'ladi)
  phone?: string; // aniq telefon raqami
  managerId?: string;
  from?: string; // YYYY-MM-DD
  to?: string;
  limit?: number;
  offset?: number;
  // EDIT-044 — minScore filter ("avliyo qidiruv" rejimi).
  // Backend faqat Analysis.overallScore >= minScore audiolari qaytaradi.
  minScore?: number;
  // EDIT-044 — sort tartibi ("score-desc" — eng yuqori score birinchi)
  sort?: "score-desc";
}

export const searchService = {
  async ask(
    question: string,
    params: SearchParams = {}
  ): Promise<ConversationSearchResult> {
    const qs = new URLSearchParams();
    if (params.dateFrom) qs.set("dateFrom", params.dateFrom);
    if (params.dateTo) qs.set("dateTo", params.dateTo);
    if (params.days) qs.set("days", String(params.days));
    if (params.limit) qs.set("limit", String(params.limit));
    const { data } = await api.post<ApiResponse<ConversationSearchResult>>(
      `/search?${qs.toString()}`,
      { question }
    );
    return data.data;
  },

  // EDIT-029 / EDIT-030 / EDIT-044 — Audio Search (DB level, AI'siz, tez)
  async audioSearch(params: AudioSearchParams): Promise<AudioSearchResponse> {
    const qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    if (params.phone) qs.set("phone", params.phone);
    if (params.managerId) qs.set("managerId", params.managerId);
    if (params.from) qs.set("from", params.from);
    if (params.to) qs.set("to", params.to);
    if (params.limit) qs.set("limit", String(params.limit));
    if (params.offset) qs.set("offset", String(params.offset));
    // EDIT-044 — minScore va sort query parametrlari
    if (typeof params.minScore === "number") {
      qs.set("minScore", String(params.minScore));
    }
    if (params.sort) qs.set("sort", params.sort);
    const { data } = await api.get<ApiResponse<AudioSearchResponse>>(
      `/search/audio?${qs.toString()}`
    );
    return data.data;
  },
};
