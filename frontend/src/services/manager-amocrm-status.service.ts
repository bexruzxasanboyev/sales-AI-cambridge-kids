// EDIT-041 — Manager AmoCRM bog'lanish status API client.
import api from "./api";
import type { ApiResponse } from "../types";

export type LinkSource = "amocrm_sync" | "sales_lead" | "manual" | "none";

export interface ManagerAmoStatus {
  managerId: string;
  managerName: string;
  email: string;
  role: string;
  isActive: boolean;
  isLinkedToAmoCRM: boolean;
  amocrmUserId: string | null;
  linkSource: LinkSource;
  salesLeadCount: number;
  audioFileCount: number;
  lastActivityAt: string | null;
  warning: string | null;
}

export interface AmoStatusListResponse {
  total: number;
  connected: number;
  disconnected: number;
  managers: ManagerAmoStatus[];
}

export interface ManagerAmoStatusDetail extends ManagerAmoStatus {
  createdAt: string;
  firstActivityAt: string | null;
  actionRecommendation: string | null;
}

export const managerAmocrmStatusService = {
  async list(opts: {
    filter?: "all" | "connected" | "disconnected";
    includeInactive?: boolean;
  } = {}): Promise<AmoStatusListResponse> {
    const params: string[] = [];
    if (opts.filter && opts.filter !== "all") {
      params.push(`filter=${opts.filter}`);
    }
    if (opts.includeInactive) {
      params.push(`includeInactive=1`);
    }
    const qs = params.length > 0 ? `?${params.join("&")}` : "";
    const { data } = await api.get<ApiResponse<AmoStatusListResponse>>(
      `/managers/amocrm-status${qs}`
    );
    return data.data;
  },

  async getOne(managerId: string): Promise<ManagerAmoStatusDetail> {
    const { data } = await api.get<ApiResponse<ManagerAmoStatusDetail>>(
      `/managers/${managerId}/amocrm-status`
    );
    return data.data;
  },
};
