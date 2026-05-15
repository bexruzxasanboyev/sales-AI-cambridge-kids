import api from "./api";

export interface ExamScenario {
  id: string;
  code: string;
  name: string;
  description: string;
  difficulty: "easy" | "medium" | "hard";
  icon: string;
  category?: "sotuv" | "qayta";
}

export interface ExamTurnResponse {
  salespersonText: string;
  clientMessage: string;
  audioBase64: string;
}

export interface ExamStartResponse {
  sessionId: string;
  scenario: { id: string; code: string; name: string; difficulty: string };
  clientMessage: string;
  audioBase64: string;
  clientName?: string | null;
  clientAge?: number | null;
  clientGender?: "male" | "female" | null;
}

export interface ExamResult {
  sessionId: string;
  status: string;
  overallScore: number;
  criteria: Record<string, { score: number; comment: string }>;
  errors: Array<{ type: string; description: string; bookRef?: string }>;
  winPoints: Array<{ description: string; bookRef?: string }>;
  coaching: Array<{
    mistake: string;
    advice: string;
    bookChapter: string;
    bookQuote: string;
  }>;
  summary: string;
  duration?: number;
  messages: Array<{ role: "salesperson" | "client"; text: string; ts: number }>;
}

export const voiceExamService = {
  async listScenarios(): Promise<ExamScenario[]> {
    const r = await api.get("/voice-exam/scenarios");
    return r.data.data;
  },

  async start(): Promise<ExamStartResponse> {
    const r = await api.post("/voice-exam/start");
    return r.data.data;
  },

  async getPending(): Promise<{
    examEnabled: boolean;
    pending: {
      scenario: ExamScenario;
      age: number | null;
      gender: "male" | "female" | null;
      name: string | null;
      assignedAt: string;
    } | null;
  }> {
    const r = await api.get("/voice-exam/pending");
    return r.data.data;
  },

  async sendTurn(sessionId: string, audioBlob: Blob): Promise<ExamTurnResponse> {
    const fd = new FormData();
    fd.append("audio", audioBlob, "turn.webm");
    const r = await api.post(`/voice-exam/${sessionId}/turn`, fd, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return r.data.data;
  },

  async finish(sessionId: string): Promise<ExamResult> {
    const r = await api.post(`/voice-exam/${sessionId}/finish`);
    return r.data.data;
  },

  async abandon(sessionId: string): Promise<void> {
    await api.post(`/voice-exam/${sessionId}/abandon`);
  },

  async getResult(sessionId: string): Promise<ExamResult> {
    const r = await api.get(`/voice-exam/${sessionId}`);
    return r.data.data;
  },

  async history(salespersonId?: string): Promise<any[]> {
    const r = await api.get("/voice-exam/history", {
      params: salespersonId ? { salespersonId } : {},
    });
    return r.data.data;
  },
};

export const examAdminService = {
  async getManagers(): Promise<any[]> {
    const r = await api.get("/voice-exam/admin/managers");
    return r.data.data;
  },
  async toggleAccess(managerId: string, enabled: boolean): Promise<void> {
    await api.post("/voice-exam/admin/toggle", { managerId, enabled });
  },
  async assign(payload: {
    managerId: string;
    scenarioId: string;
    clientAge?: number;
    clientGender?: "male" | "female";
    clientName?: string;
  }): Promise<void> {
    await api.post("/voice-exam/admin/assign", payload);
  },
  async unassign(managerId: string): Promise<void> {
    await api.delete(`/voice-exam/admin/assign/${managerId}`);
  },
  async assignAuto(managerId: string): Promise<{
    scenario: { id: string; code: string; name: string; icon: string; difficulty: string };
    clientAge: number;
    clientGender: "male" | "female";
    clientName: string;
    reason: string;
    basedOnAudio: { id: string; mezonScore: number; mezonName: string } | null;
  }> {
    const r = await api.post("/voice-exam/admin/assign-auto", { managerId });
    return r.data.data;
  },
  async assignCompanyTest(managerId: string): Promise<void> {
    await api.post("/voice-exam/admin/assign-company-test", { managerId });
  },
};

// ─── Kompaniya testi (imtihonning ikkinchi qismi) ─────────────────────────
export interface CompanyTestQuestionForClient {
  q: string;
  options: string[];
  topic?: string;
}

export interface CompanyTestStartResult {
  attemptId: string;
  passScore: number;
  total: number;
  questions: CompanyTestQuestionForClient[];
  isRetry?: boolean;
}

export interface CompanyTestSubmitResult {
  score: number;
  passed: boolean;
  correctCount: number;
  total: number;
  passScore: number;
  perQuestion: Array<{
    correct: boolean;
    correctShuffledIdx: number;
    explanation: string;
  }>;
  wrongQuestionIndices: number[];
}

export const companyTestService = {
  async start(): Promise<CompanyTestStartResult> {
    const r = await api.post("/voice-exam/company-test/start");
    return r.data.data;
  },
  async submit(attemptId: string, answers: number[]): Promise<CompanyTestSubmitResult> {
    const r = await api.post(`/voice-exam/company-test/${attemptId}/submit`, { answers });
    return r.data.data;
  },
  async retryWrong(attemptId: string): Promise<CompanyTestStartResult> {
    const r = await api.post(`/voice-exam/company-test/${attemptId}/retry-wrong`);
    return r.data.data;
  },
  async history(managerId?: string): Promise<Array<{
    id: string;
    score: number | null;
    passed: boolean;
    startedAt: string;
    completedAt: string | null;
    manager: { id: string; name: string; role: string };
  }>> {
    const r = await api.get("/voice-exam/company-test/history", {
      params: managerId ? { managerId } : {},
    });
    return r.data.data;
  },
  async result(attemptId: string): Promise<{
    id: string;
    score: number | null;
    passed: boolean;
    startedAt: string;
    completedAt: string | null;
    questions: Array<{ q: string; options: string[]; correctIdx: number; explanation: string; topic?: string }>;
    perQuestion: Array<{ correct: boolean; correctShuffledIdx: number; explanation: string }> | null;
    answers: number[] | null;
    optionsOrder: number[][];
    managerId: string;
  }> {
    const r = await api.get(`/voice-exam/company-test/${attemptId}`);
    return r.data.data;
  },
  async adminPool(): Promise<{
    count: number;
    updatedAt: string | null;
    questions: Array<{ q: string; options: string[]; correctIdx: number; explanation: string; topic?: string }>;
  }> {
    const r = await api.get("/voice-exam/company-test/admin/pool");
    return r.data.data;
  },
  async adminRegenerate(): Promise<{ count: number; updatedAt: string }> {
    const r = await api.post("/voice-exam/company-test/admin/regenerate");
    return r.data.data;
  },
};

export const examStatsService = {
  async leaderboard(period: "week" | "month" | "all" = "all") {
    const r = await api.get("/exam-stats/leaderboard", { params: { period } });
    const data = r.data.data;
    return Array.isArray(data) ? data : (data?.rows || []);
  },
  async progress(salespersonId?: string) {
    const r = await api.get("/exam-stats/progress", {
      params: salespersonId ? { salespersonId } : {},
    });
    return r.data.data;
  },
  async managerDashboard() {
    const r = await api.get("/exam-stats/manager-dashboard");
    return r.data.data;
  },
};

export const featurePermissionsService = {
  async me(): Promise<{ role: string; features: Record<string, boolean> }> {
    const r = await api.get("/feature-permissions/me");
    return r.data.data;
  },
  async list() {
    const r = await api.get("/feature-permissions");
    return r.data.data;
  },
  async set(feature: string, role: string, enabled: boolean) {
    await api.put("/feature-permissions", { feature, role, enabled });
  },
};
