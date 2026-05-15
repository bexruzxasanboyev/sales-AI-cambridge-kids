// EDIT-038 — Course Tariff (Konsultant tarif) API client.
//
// Backend BigInt'larni string sifatida qaytaradi (JSON limitation).
// UI ularni Number'ga konvertatsiya qiladi (10^15 dan kam — xavfsiz).
import api from "./api";
import type { ApiResponse } from "../types";

export type TariffDiscountType = "percent" | "fixed";

export interface TariffDiscount {
  name: string;
  type: TariffDiscountType;
  value: number;
  condition?: string; // "register_today" | "period:YYYY-MM-DD..YYYY-MM-DD"
}

export interface CourseTariff {
  id: string;
  companyId: string;
  name: string;
  description: string | null;
  basePrice: string; // BigInt as string
  monthCount: number;
  startMonth: number;
  discounts: TariffDiscount[];
  smsEnabled: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CourseTariffInput {
  name: string;
  description?: string;
  basePrice: string | number;
  monthCount?: number;
  startMonth?: number;
  discounts?: TariffDiscount[];
  smsEnabled?: boolean;
  isActive?: boolean;
  sortOrder?: number;
}

export interface CourseTariffUpdateInput {
  name?: string;
  description?: string;
  basePrice?: string | number;
  monthCount?: number;
  startMonth?: number;
  discounts?: TariffDiscount[];
  smsEnabled?: boolean;
  isActive?: boolean;
  sortOrder?: number;
}

export interface TariffCalculateResult {
  tariffId: string;
  tariffName: string;
  basePrice: string;
  finalPrice: string;
  totalDiscount: string;
  appliedDiscounts: Array<{
    name: string;
    type: TariffDiscountType;
    value: number;
    applied: string;
    condition?: string;
  }>;
  trajectory: {
    startMonth: number;
    endMonth: number;
    monthCount: number;
  };
  smsEnabled: boolean;
}

export const tariffService = {
  async list(includeInactive = false): Promise<CourseTariff[]> {
    const qs = includeInactive ? "?includeInactive=1" : "";
    const { data } = await api.get<ApiResponse<CourseTariff[]>>(`/tariffs${qs}`);
    return data.data;
  },

  async get(id: string): Promise<CourseTariff> {
    const { data } = await api.get<ApiResponse<CourseTariff>>(`/tariffs/${id}`);
    return data.data;
  },

  async create(payload: CourseTariffInput): Promise<CourseTariff> {
    const { data } = await api.post<ApiResponse<CourseTariff>>("/tariffs", payload);
    return data.data;
  },

  async update(
    id: string,
    payload: CourseTariffUpdateInput
  ): Promise<CourseTariff> {
    const { data } = await api.put<ApiResponse<CourseTariff>>(
      `/tariffs/${id}`,
      payload
    );
    return data.data;
  },

  async remove(id: string): Promise<{ message: string; id: string }> {
    const { data } = await api.delete<ApiResponse<{ message: string; id: string }>>(
      `/tariffs/${id}`
    );
    return data.data;
  },

  async calculate(
    id: string,
    activeConditions: string[] = []
  ): Promise<TariffCalculateResult> {
    const { data } = await api.post<ApiResponse<TariffCalculateResult>>(
      `/tariffs/${id}/calculate`,
      { activeConditions }
    );
    return data.data;
  },
};
