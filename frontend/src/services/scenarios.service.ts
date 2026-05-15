import api from "./api";
import { ApiResponse } from "../types";

export type ScenarioCategory = "presale" | "qayta" | "sotuv" | "aftersale";

export interface ScenarioBranch {
  clientResponse: string;
  managerReply: string;
}

export interface ScenarioSection {
  id: string;
  title: string;
  managerScript: string;
  branches?: ScenarioBranch[];
  note?: string;
}

export interface Scenario {
  id: string;
  companyId: string;
  category: ScenarioCategory;
  title: string;
  sections: ScenarioSection[];
  generatedAt: string;
  updatedAt: string;
  isEdited: boolean;
}

export interface GenerateResult {
  generated: number;
  failed: number;
  errors: string[];
}

export const scenariosService = {
  async list(): Promise<Scenario[]> {
    const { data } = await api.get<ApiResponse<Scenario[]>>("/scenarios");
    return data.data;
  },
  async generateAll(): Promise<GenerateResult> {
    const { data } = await api.post<ApiResponse<GenerateResult>>(
      "/scenarios/generate"
    );
    return data.data;
  },
  async update(
    id: string,
    patch: { title?: string; sections?: ScenarioSection[] }
  ): Promise<Scenario> {
    const { data } = await api.put<ApiResponse<Scenario>>(
      `/scenarios/${id}`,
      patch
    );
    return data.data;
  },
};
