// EDIT-005 — FilterPreset typed API client.
//
// Saqlanadigan filter to'plamlari. Foydalanuvchi har sahifa uchun nomlangan
// filter state'larini saqlay oladi va dropdown'dan tezda qaytaradi.
//
// Backend: /api/filter-presets

import api from "./api";
import type { ApiResponse } from "../types";

export type FilterPresetPageContext =
  | "sales"
  | "dashboard"
  | "leads"
  | "audit"
  | "audio"
  | "voronka"
  | "rating";

// `criteria` — istalgan filter sozlamasi (sahifaga qarab har xil bo'ladi).
// Sales sahifa odatda quyidagi field'lardan foydalanadi:
//   - pipelineIds: number[]      (voronka raqamlari)
//   - sourceIds:   string[]      (Bitrix Lead.SOURCE_ID yoki AmoCRM tag)
//   - managerIds:  string[]
//   - dateFrom:    string (YYYY-MM-DD)
//   - dateTo:      string (YYYY-MM-DD)
//   - period:      "today" | "week" | "month" | "custom"
export interface FilterPresetCriteria {
  pipelineIds?: number[];
  sourceIds?: string[];
  managerIds?: string[];
  dateFrom?: string;
  dateTo?: string;
  period?: string;
  [key: string]: unknown;
}

export interface FilterPreset {
  id: string;
  companyId: string;
  userId: string | null;
  name: string;
  pageContext: FilterPresetPageContext;
  criteria: FilterPresetCriteria;
  isShared: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FilterPresetCreateInput {
  name: string;
  pageContext: FilterPresetPageContext;
  criteria: FilterPresetCriteria;
  isShared?: boolean;
}

export interface FilterPresetUpdateInput {
  name?: string;
  criteria?: FilterPresetCriteria;
  isShared?: boolean;
}

export const filterPresetService = {
  async list(pageContext?: FilterPresetPageContext): Promise<FilterPreset[]> {
    const { data } = await api.get<ApiResponse<FilterPreset[]>>(
      "/filter-presets",
      { params: pageContext ? { pageContext } : {} }
    );
    return data.data;
  },

  async get(id: string): Promise<FilterPreset> {
    const { data } = await api.get<ApiResponse<FilterPreset>>(
      `/filter-presets/${id}`
    );
    return data.data;
  },

  async create(payload: FilterPresetCreateInput): Promise<FilterPreset> {
    const { data } = await api.post<ApiResponse<FilterPreset>>(
      "/filter-presets",
      payload
    );
    return data.data;
  },

  async update(
    id: string,
    payload: FilterPresetUpdateInput
  ): Promise<FilterPreset> {
    const { data } = await api.put<ApiResponse<FilterPreset>>(
      `/filter-presets/${id}`,
      payload
    );
    return data.data;
  },

  async remove(id: string): Promise<void> {
    await api.delete(`/filter-presets/${id}`);
  },

  async share(id: string, isShared = true): Promise<FilterPreset> {
    const { data } = await api.post<ApiResponse<FilterPreset>>(
      `/filter-presets/${id}/share`,
      { isShared }
    );
    return data.data;
  },
};
