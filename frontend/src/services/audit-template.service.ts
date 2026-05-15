// EDIT-021 — Audit Template typed API client.
//
// Backend: /api/audit-templates (admin-only).
// Template strukturasi — JSON criteria: [{name, weight, description?, sortOrder, criteria: [{name, weight, description?}]}].

import api from "./api";
import type { ApiResponse } from "../types";

export interface AuditTemplateChildCriteria {
  name: string;
  description?: string;
  weight?: number;
  sortOrder?: number;
}

export interface AuditTemplateCategory {
  name: string;
  description?: string;
  weight?: number | null;
  sortOrder?: number;
  criteria?: AuditTemplateChildCriteria[];
}

export interface AuditTemplate {
  id: string;
  companyId: string;
  name: string;
  description: string | null;
  isDefault: boolean;
  isActive: boolean;
  criteria: AuditTemplateCategory[];
  createdAt: string;
  updatedAt: string;
}

export interface AuditTemplateInput {
  name: string;
  description?: string;
  isDefault?: boolean;
  criteria: AuditTemplateCategory[];
}

export interface AuditTemplateUpdateInput {
  name?: string;
  description?: string;
  isDefault?: boolean;
  criteria?: AuditTemplateCategory[];
}

export interface AuditTemplateApplyResult {
  message: string;
  templateId: string;
  createdCategories: number;
  createdCriteria: number;
}

export const auditTemplateService = {
  async list(): Promise<AuditTemplate[]> {
    const { data } = await api.get<ApiResponse<AuditTemplate[]>>(
      "/audit-templates"
    );
    return data.data;
  },

  async get(id: string): Promise<AuditTemplate> {
    const { data } = await api.get<ApiResponse<AuditTemplate>>(
      `/audit-templates/${id}`
    );
    return data.data;
  },

  async create(payload: AuditTemplateInput): Promise<AuditTemplate> {
    const { data } = await api.post<ApiResponse<AuditTemplate>>(
      "/audit-templates",
      payload
    );
    return data.data;
  },

  async update(
    id: string,
    payload: AuditTemplateUpdateInput
  ): Promise<AuditTemplate> {
    const { data } = await api.put<ApiResponse<AuditTemplate>>(
      `/audit-templates/${id}`,
      payload
    );
    return data.data;
  },

  async remove(id: string): Promise<void> {
    await api.delete(`/audit-templates/${id}`);
  },

  async apply(id: string): Promise<AuditTemplateApplyResult> {
    const { data } = await api.post<ApiResponse<AuditTemplateApplyResult>>(
      `/audit-templates/${id}/apply`
    );
    return data.data;
  },
};
