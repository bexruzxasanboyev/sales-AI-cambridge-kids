// EDIT-039 — Geo / Office Region API client.
import api from "./api";
import type { ApiResponse } from "../types";

export type OfferType = "office_visit" | "online_only" | "both";

export interface OfficeRegion {
  id: string;
  companyId: string;
  region: string;
  address: string | null;
  contact: string | null;
  offerType: OfferType;
  note: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface OfficeRegionInput {
  region: string;
  address?: string;
  contact?: string;
  offerType?: OfferType;
  note?: string;
  sortOrder?: number;
  isActive?: boolean;
}

export interface LeadGeoSuggestion {
  leadId: number;
  clientRegion: string | null;
  clientName?: string | null;
  suggestion: OfferType;
  matchedOffice: {
    id: string;
    region: string;
    address: string | null;
    contact: string | null;
    note: string | null;
    offerType: OfferType;
  } | null;
  message: string;
}

export interface RegionStats {
  totalRegions: number;
  totalClients: number;
  officesCount: number;
  stats: Array<{
    region: string;
    clientCount: number;
    hasOffice: boolean;
    offerType: OfferType;
    officeAddress: string | null;
  }>;
}

export const geoService = {
  async getRegionsList(): Promise<string[]> {
    const { data } = await api.get<ApiResponse<string[]>>(
      "/geo/uzbekistan-regions"
    );
    return data.data;
  },

  async listOffices(includeInactive = false): Promise<OfficeRegion[]> {
    const qs = includeInactive ? "?includeInactive=1" : "";
    const { data } = await api.get<ApiResponse<OfficeRegion[]>>(
      `/geo/regions${qs}`
    );
    return data.data;
  },

  async createOffice(payload: OfficeRegionInput): Promise<OfficeRegion> {
    const { data } = await api.post<ApiResponse<OfficeRegion>>(
      "/geo/regions",
      payload
    );
    return data.data;
  },

  async updateOffice(
    id: string,
    payload: Partial<OfficeRegionInput>
  ): Promise<OfficeRegion> {
    const { data } = await api.put<ApiResponse<OfficeRegion>>(
      `/geo/regions/${id}`,
      payload
    );
    return data.data;
  },

  async removeOffice(id: string): Promise<{ message: string; id: string }> {
    const { data } = await api.delete<ApiResponse<{ message: string; id: string }>>(
      `/geo/regions/${id}`
    );
    return data.data;
  },

  async getLeadSuggestion(leadId: number): Promise<LeadGeoSuggestion> {
    const { data } = await api.get<ApiResponse<LeadGeoSuggestion>>(
      `/geo/leads/${leadId}/suggestion`
    );
    return data.data;
  },

  async getStats(): Promise<RegionStats> {
    const { data } = await api.get<ApiResponse<RegionStats>>("/geo/stats");
    return data.data;
  },
};
