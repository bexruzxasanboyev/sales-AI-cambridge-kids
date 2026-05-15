// EDIT-028 — Followup tasks (ishlanayotgan lidlar uchun qayta qo'ng'iroq reja)
//
// Backend: GET /api/followup-tasks
// Sotuvchi rejimi — faqat o'z tasklarini ko'radi (req.userRole === "manager")
// Admin/ROP — managerId filter bilan kim qaysi taskka mas'ul ekanini ko'radi.

import api from "./api";
import type { ApiResponse } from "../types";

export interface FollowupTask {
  audioFileId: string;
  leadId: number | null;
  clientPhone: string | null;
  managerId: string | null;
  managerName: string | null;
  pipelineName: string | null;
  sourceId: string | null;
  sourceName: string | null;
  followupReason: string | null;
  followupReasonLabel: string;
  followupPhrase: string | null;
  followupDeadline: string | null;
  daysUntilDue: number;
  isOverdue: boolean;
  callDate: string | null;
  leadHeatScore: number | null;
  priority: "high" | "medium" | "low";
}

export interface FollowupListResponse {
  tasks: FollowupTask[];
  total: number;
  overdue: number;
  today: number;
}

export interface FollowupListParams {
  managerId?: string;
  pipelineName?: string;
  status?: "all" | "overdue" | "today" | "upcoming";
  sortBy?: "dueDate" | "daysOverdue" | "leadHeatScore";
  limit?: number;
}

export const followupService = {
  async list(params: FollowupListParams = {}): Promise<FollowupListResponse> {
    const q = new URLSearchParams();
    if (params.managerId && params.managerId !== "all")
      q.set("managerId", params.managerId);
    if (params.pipelineName) q.set("pipelineName", params.pipelineName);
    if (params.status) q.set("status", params.status);
    if (params.sortBy) q.set("sortBy", params.sortBy);
    if (params.limit) q.set("limit", String(params.limit));
    const qs = q.toString();
    const { data } = await api.get<ApiResponse<FollowupListResponse>>(
      `/followup-tasks${qs ? "?" + qs : ""}`,
    );
    return data.data;
  },
};
