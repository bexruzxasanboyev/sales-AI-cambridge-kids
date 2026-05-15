export interface Company {
  id: string;
  name: string;
  username: string;
  plan: string;
  dailyLimit: number;
  telegramId: string | null;
  telegramEnabled: boolean;
  sendEachAnalysis: boolean;
  dailySummaryEnabled: boolean;
  createdAt: string;
  // EDIT-042 — 2FA holati (UI'da Profile/2FA tab'i uchun)
  twoFactorEnabled?: boolean;
}

export interface Manager {
  id: string;
  name: string;
  email: string;
  companyId: string;
  isActive: boolean;
  createdAt: string;
  canViewDashboard?: boolean;
  canViewAll?: boolean;
  canViewRating?: boolean;
  attendanceEnabled?: boolean;
  role?: string;
  photoUrl?: string | null;
  audioFiles?: AudioFile[];
}

export interface AudioFile {
  id: string;
  fileName: string;
  fileUrl: string;
  managerId: string | null;
  manager?: Manager;
  // EDIT-031 — Lid hozir kimga mas'ul (qo'ng'iroq egasidan farq qilishi mumkin).
  // Faqat managerId != leadResponsibleManager.id holatda qaytariladi.
  leadResponsibleManager?: {
    id: string;
    name: string;
    photoUrl: string | null;
    customPhotoUrl: string | null;
  } | null;
  companyId: string;
  phoneNumber: string | null;
  duration: number | null;
  category: string;
  status: "pending" | "processing" | "done" | "error" | "no_conversation" | "disconnected" | "transferred" | "too_short";
  transcription: string | null;
  analysis?: Analysis;
  crmLeadId: string | null;
  callDate: string | null;
  leadCreatedAt: string | null;
  firstContactAt: string | null;
  pipelineName: string | null;
  sourceId: string | null;
  sourceName: string | null;
  statusName: string | null;
  leadTags: string | null;
  leadId: number | null;
  isSale: boolean;
  createdAt: string;
}

export interface CriteriaScore {
  score: number;
  comment: string;
}

export interface AnalysisError {
  type: string;
  description: string;
  timestamp: string;
}

export interface WinLossPoint {
  description: string;
  timestamp: string;
}

export interface Objection {
  type: string;
  count: number;
}

export interface CriticalMoment {
  timestamp: string;
  whatHappened: string;
  whatManagerDid: string;
  whatToDoInstead: string;
  technique: string;
}

export interface CoachingInsights {
  speechRatioAlert: boolean;
  surrenderedObjections: number;
  openEnding: boolean;
  criticalMoments: CriticalMoment[];
  topWin: string;
  quickFix: string;
  dealRiskScore: number;
}

// ─── Follow-up Signal (B2-2) ──────────────────────────────────────────────
export interface FollowupSignal {
  requiresFollowup: boolean;
  followupReason: string | null;
  followupPhrase: string | null;
  suggestedDeadlineDays: number;
}

// ─── Promise tracking (B2-9) ──────────────────────────────────────────────
export interface ManagerPromise {
  what: string;
  deadline: string;
  deadlineDays: number;
  timestamp: string;
  completed?: boolean;
}

// ─── MEDDIC/BANT (B3-4) ──────────────────────────────────────────────────
// SOPRANO — 7 bosqichli kashfiyot texnikasi
export interface SopranoStage {
  asked: boolean;
  value: string | null;
  evidence: string | null;
}
export interface DealQualification {
  situation: SopranoStage;
  experience: SopranoStage;
  problem: SopranoStage;
  decisionMaker: SopranoStage;
  alternatives: SopranoStage;
  nuances: SopranoStage;
  limits: SopranoStage;
  overallQualification: number;
}

// ─── Respect indicators (B3-10) ──────────────────────────────────────────
export interface RespectIndicators {
  ageAppropriateTone: number;
  noPrematureClosing: number;
  activeListening: number;
  respectScore: number;
  notes: string;
}

// ─── B4-1: Extended analysis fields ──────────────────────────────────────
export interface CallPhase {
  name: string;
  startTime: string;
  endTime: string;
  qualityScore: number;
  notes: string;
}
export interface CallStructure {
  phases: CallPhase[];
  totalDurationSec: number;
  structureScore: number;
}

export type SopranoCategory =
  | "situation"
  | "objective"
  | "problem"
  | "resources"
  | "alternatives"
  | "need"
  | "outcome"
  | null;
export interface QuestionItem {
  text: string;
  timestamp: string;
  type: "open" | "closed";
  sopranoCategory?: SopranoCategory;
  // Legacy — eski tahlillar uchun
  spinCategory?: "situation" | "problem" | "implication" | "need_payoff" | null;
}
export interface SopranoBreakdown {
  situation: number;
  objective: number;
  problem: number;
  resources: number;
  alternatives: number;
  need: number;
  outcome: number;
}
// Legacy SPIN breakdown — eski analizlarda saqlanib qolgan.
// Yangi analizlar faqat sopranoBreakdown yozadi, lekin UI ikkalasini ham
// ko'rsata olishi kerak (backward-compat).
export interface SpinBreakdown {
  situation: number;
  problem: number;
  implication: number;
  needPayoff: number;
}

export interface QuestionsBreakdown {
  managerTotal: number;
  clientTotal: number;
  openCount: number;
  closedCount: number;
  sopranoBreakdown?: SopranoBreakdown;
  spinBreakdown?: SpinBreakdown;
  topManagerQuestions: QuestionItem[];
  topClientQuestions: QuestionItem[];
  questionQualityScore: number;
}

export interface CloseAttempt {
  timestamp: string;
  type: "soft" | "direct" | "trial" | "assumptive";
  phrase: string;
  clientResponse?: string;
  successful: boolean;
}
export interface CloseAttemptsBlock {
  attempts: CloseAttempt[];
  totalCount: number;
  quality: "none" | "weak" | "good" | "excellent";
  recommendation: string;
}

export interface VoiceOfCustomer {
  mainPain: string | null;
  expectations: string[];
  buyingCriteria: string[];
  competitorsMentioned: Array<{ name: string; context: string; timestamp: string }>;
  budgetHints: Array<{ phrase: string; timestamp: string; amount?: string }>;
  urgencySignals: string[];
}

export interface IntentSignal {
  phrase: string;
  timestamp: string;
  interpretation: string;
}
export interface IntentSignalsBlock {
  strong: IntentSignal[];
  weak: IntentSignal[];
  overallScore: number;
  trend: "growing" | "stable" | "declining";
}

export interface Analysis {
  id: string;
  audioFileId: string;
  summary: string;
  overallScore: number;
  leadQuality: "sovuq" | "iliq" | "issiq";
  leadScore: number;
  criteria: Record<string, CriteriaScore>;
  errors: AnalysisError[];
  winPoints: WinLossPoint[];
  lossPoints: WinLossPoint[];
  objections: Objection[];
  managerSpeech: number;
  clientSpeech: number;
  coachingInsights?: CoachingInsights;
  // Sud Agent (B5-1) — qisqa qo'ng'iroqlar reytingga ta'sir qilmasligi uchun
  judgeSkipped?: boolean;
  judgeReason?: string | null;
  judgeOverridden?: boolean; // admin/rop qo'lda Sud qarorini bekor qilgan
  // Bosqich 2 + 3
  requiresFollowup?: boolean;
  followupReason?: string | null;
  followupPhrase?: string | null;
  followupDeadline?: string | null;
  followupCompleted?: boolean;
  promises?: ManagerPromise[];
  qualification?: DealQualification;
  respect?: RespectIndicators;
  leadHeatScore?: number | null;
  // B4-1 kengaytirilgan field'lar
  callStructure?: CallStructure | null;
  questionsData?: QuestionsBreakdown | null;
  closeAttempts?: CloseAttemptsBlock | null;
  voiceOfCustomer?: VoiceOfCustomer | null;
  intentSignals?: IntentSignalsBlock | null;
  createdAt: string;
}

export interface ManagerGrowthCard {
  managerId: string;
  managerName: string;
  period: string;
  totalCalls: number;
  salesCount: number;
  qaScore: number;
  conversionRate: number;
  avgManagerSpeech: number;
  strengthAreas: string[];
  weakAreas: string[];
  mainIssue: string;
  quickFix: string;
  eliteGap: {
    topPerformerName: string;
    topPerformerConversion: number;
    topPerformerSales?: number;
    topPerformerCalls?: number;
    myConversion: number;
    gap: number;
    lostDealsEstimate?: number;
    mainDifference: string;
    topPerformerAvgSpeech: number;
    myAvgSpeech: number;
    differences?: string[];
    topTechniques?: Array<{ name: string; example: string; frequency?: string }>;
    keyPhrases?: string[];
    objectionResponses?: Array<{ objectionType: string; response: string }>;
    actionableSteps?: string[];
    closingStyle?: string;
  } | null;
  topLearning: {
    skill: string;
    currentScore: number;
    practiceScript: string;
    technique: string;
  } | null;
  weeklyProgress: Array<{ week: string; avgScore: number; conversion: number }>;
}

export interface FunnelLeakSolution {
  technique: string;
  steps: string[];
  example: string;
}

export interface FunnelLeakage {
  period: string;
  totalCalls: number;
  totalSales: number;
  conversionRate: number;
  funnelLeaks: {
    speechRatioViolations: {
      count: number;
      percent: number;
      title: string;
      problem: string;
      impact: string;
      worstManagers: Array<{ managerId: string; managerName: string; ratio: number }>;
      solution: FunnelLeakSolution;
    } | null;
    surrenderedObjections: {
      count: number;
      totalWithObjection: number;
      percent: number;
      title: string;
      problem: string;
      impact: string;
      byType: Array<{ type: string; surrendered: number; total: number }>;
      worstManagers: Array<{ managerId: string; managerName: string; surrendered: number; total: number; rate: number }>;
      estimatedLostDeals: number;
      solution: FunnelLeakSolution;
    } | null;
    openEndings: {
      count: number;
      percent: number;
      title: string;
      problem: string;
      impact: string;
      worstManagers: Array<{ managerId: string; managerName: string; count: number }>;
      estimatedLostDeals: number;
      solution: FunnelLeakSolution;
    } | null;
  };
  totalEstimatedLostDeals: number;
  insight: string;
}

export interface CriteriaCategory {
  id: string;
  name: string;
  description: string | null;
  companyId: string;
  // EDIT-019/020 — kategoriya vazni (0-100, % sifatida)
  weight?: number | null;
  sortOrder?: number | null;
  criteria: Criteria[];
}

export interface Criteria {
  id: string;
  name: string;
  description: string;
  categoryId: string;
  weight: number;
}

export interface DashboardStats {
  totalCalls: number;
  totalSynced: number;
  avgScore: number;
  topScore: { score: number; date: string };
  growthRate: number;
  avgDuration: number;
  totalDuration: number;
}

export interface Rating {
  manager: Manager;
  criteriaScore: number;
  overallScore: number;
  callsCount: number;
  sales: number;
}

export interface ManagerUser {
  id: string;
  name: string;
  email: string;
  role: string;
  companyId: string;
  companyName: string;
  canViewDashboard: boolean;
  canViewAll: boolean;
  canViewRating: boolean;
  attendanceEnabled?: boolean;
  isActive: boolean;
  // EDIT-042 — 2FA holati (UI'da Profile/2FA tab'i uchun)
  twoFactorEnabled?: boolean;
}

export interface AuthResponse {
  token: string;
  role: "company" | "manager";
  company?: Company;
  user?: ManagerUser;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  error?: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

// ═══════════════════════════════════════════════════════════════════════════
// BOSQICH 2 + 3 — Eko sistema tiplari
// ═══════════════════════════════════════════════════════════════════════════

// ─── Re-engagement (B2-1) ────────────────────────────────────────────────
export type LeadHealthStatus = "healthy" | "risk" | "abandoned";

export interface LeadHealthRow {
  leadId: number;
  clientPhone: string | null;
  managerId: string | null;
  managerName: string | null;
  totalCalls: number;
  firstCallAt: string;
  lastCallAt: string;
  daysSinceLast: number;
  status: LeadHealthStatus;
  lastCallSummary?: string;
  followupReason?: string | null;
}

// ─── Lead Journey (B2-3 + B2-8) ──────────────────────────────────────────
export interface JourneyCall {
  audioFileId: string;
  callDate: string | null;
  managerName: string | null;
  duration: number | null;
  category: string;
  status: string;
  isSale: boolean;
  score: number | null;
  summary: string | null;
  leadQuality: string | null;
  requiresFollowup: boolean;
  followupCompleted: boolean;
  followupReason: string | null;
  followupPhrase: string | null;
  topObjections: Array<{ type: string; count: number }>;
  topErrors: Array<{ type: string }>;
  leadHeatScore: number | null;
  dealRiskScore: number | null;
  sentiment: "positive" | "neutral" | "negative";
}

// EDIT-032 — Cross-potok assignment history (Madina misol)
export interface AssignmentEntry {
  id: string;
  managerId: string;
  managerName: string | null;
  pipelineId: number | null;
  pipelineName: string | null;
  assignedAt: string;
  unassignedAt: string | null;
  reason: string | null;
  resultStatus: "won" | "lost" | "transferred" | "in_progress" | null;
  note: string | null;
  callsInPeriod: number;
  avgScoreInPeriod: number | null;
}

export interface LeadJourneyData {
  leadId: number;
  clientPhone: string | null;
  companyId: string;
  currentStatusName: string | null;
  pipelineName: string | null;
  leadCreatedAt: string | null;
  saleClosedAt: string | null;
  isSale: boolean;
  saleAmount: number | null;
  totalCalls: number;
  firstCallAt: string | null;
  lastCallAt: string | null;
  daysSinceLast: number;
  calls: JourneyCall[];
  sentimentTrajectory: "improving" | "stable" | "declining";
  avgScoreTrend: number[];
  topObjections: Array<{ type: string; count: number }>;
  // EDIT-032 — har sotuvchi qachon ishlagan, qaysi potokda, natija
  assignments: AssignmentEntry[];
  aiSummary: {
    whatClientWants: string;
    mainObjections: string[];
    currentStatus: string;
    nextAction: string;
    riskLevel: "low" | "medium" | "high";
  };
}

// ─── Objection Library (B2-4) ────────────────────────────────────────────
export interface ObjectionLibraryEntry {
  type: string;
  count: number;
  frequency: number;
  description: string;
  bestResponses: Array<{
    managerName: string;
    quote: string;
    callId: string;
    worked: boolean;
  }>;
  avoidResponses: Array<{
    quote: string;
    why: string;
  }>;
  technique: string;
  aiSuggestions?: string[]; // 3 ta AI maslahat — har doim qo'shiladi
}

export interface ObjectionLibrary {
  generatedAt: string;
  totalCallsAnalyzed: number;
  entries: ObjectionLibraryEntry[];
}

// ─── Smart Trackers (B3-5) ───────────────────────────────────────────────
export interface SmartTracker {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  hitCount?: number;
}

// ─── Playlists (B3-6) ────────────────────────────────────────────────────
export interface PlaylistDefinition {
  key: string;
  name: string;
  description: string;
  emoji: string;
}

export interface PlaylistItem {
  audioFileId: string;
  callDate: string | null;
  managerName: string | null;
  phoneNumber: string | null;
  duration: number | null;
  score: number | null;
  summary: string | null;
  isSale: boolean;
  topObjection: string | null;
}

// ─── EDIT-033 — Haftalik Smart Playlist snapshot ─────────────────────────
export type WeeklyPlaylistCategory =
  | "best_call"
  | "best_hot_lead"
  | "best_objection_win"
  | "open_ending_best"
  | "won_week"
  | "lost_week"
  | "best_seller_week"
  | "weakest_seller_week";

export interface WeeklyPlaylistDefinition {
  category: WeeklyPlaylistCategory;
  name: string;
  description: string;
  emoji: string;
}

export interface WeeklyPlaylistItem {
  audioFileId: string;
  callDate: string | null;
  managerId: string | null;
  managerName: string | null;
  phoneNumber: string | null;
  duration: number | null;
  score: number | null;
  summary: string | null;
  isSale: boolean;
  topObjection: string | null;
}

export interface WeeklyPlaylist {
  id: string;
  category: WeeklyPlaylistCategory | string;
  rationale: string | null;
  meta: Record<string, unknown> | null;
  count: number;
  items: WeeklyPlaylistItem[];
}

export interface WeeklyPlaylistsResponse {
  weekStart: string;
  definitions: WeeklyPlaylistDefinition[];
  playlists: WeeklyPlaylist[];
}

// ─── EDIT-034 — Haftalik Voice Awards ────────────────────────────────────
export type WeeklyAwardCategory =
  | "best_seller"
  | "best_call"
  | "biggest_growth"
  | "best_objection"
  | "weakest_seller";

export interface WeeklyAwardDefinition {
  category: WeeklyAwardCategory;
  name: string;
  emoji: string;
  description: string;
}

export interface WeeklyAwardItem {
  id: string;
  category: WeeklyAwardCategory | string;
  managerId: string | null;
  managerName: string | null;
  audioId: string | null;
  rationale: string | null;
  meta: Record<string, unknown> | null;
  audio: {
    id: string;
    phoneNumber: string | null;
    callDate: string | null;
    duration: number | null;
    score: number | null;
  } | null;
}

export interface WeeklyAwardsResponse {
  weekStart: string;
  definitions: WeeklyAwardDefinition[];
  awards: WeeklyAwardItem[];
}

// ─── Conversation Search (B3-8) ──────────────────────────────────────────
export interface ConversationSearchSource {
  audioFileId: string;
  callDate: string | null;
  managerName: string | null;
  clientPhone: string | null;
  clientName: string | null;
  context: string;
  clientQuote: string | null;
  managerResponse: string | null;
  suggestedSolution: string;
  timestamp: string | null; // "MM:SS"
  matchedRef: number;
}

export interface ConversationSearchStats {
  totalCalls: number;
  uniqueClients: number;
  uniqueManagers: number;
  topPhrases: Array<{ phrase: string; count: number }>;
}

export interface ConversationSearchResult {
  question: string;
  answer: string;
  sourceCount: number;
  stats: ConversationSearchStats;
  sources: ConversationSearchSource[];
}

// ─── Audio Search (EDIT-029 + EDIT-030) ────────────────────────────────────
export interface AudioSearchResult {
  audioFileId: string;
  fileName: string;
  callDate: string | null;
  duration: number | null;
  managerId: string | null;
  managerName: string | null;
  managerPhotoUrl: string | null;
  clientPhone: string | null;
  clientName: string | null;
  pipelineName: string | null;
  sourceName: string | null;
  statusName: string | null;
  isSale: boolean;
  overallScore: number | null;
  leadQuality: string | null;
  summary: string | null;
  matchedFields: string[];
  snippet: string | null;
}

export interface AudioSearchResponse {
  total: number;
  offset: number;
  limit: number;
  results: AudioSearchResult[];
  query: {
    text: string | null;
    phone: string | null;
    phoneNormalized: string | null;
    managerId: string | null;
    dateFrom: string | null;
    dateTo: string | null;
  };
}

// ─── EDIT-035 — Training (Test sotuvchi) ───────────────────────────────────
export type TrainingStatus = "in_progress" | "completed" | "abandoned";

export interface TrainingSession {
  id: string;
  managerId: string;
  companyId: string;
  scenarioName: string;
  scenarioCode: string | null;
  audioId: string | null;
  feedback: string | null;
  score: number | null;
  status: TrainingStatus;
  brief: string | null;
  startedAt: string;
  completedAt: string | null;
  manager?: { id: string; name: string; role: string };
}

export interface TrainingStatsItem {
  managerId: string;
  managerName: string;
  role: string;
  total: number;
  completed: number;
  avgScore: number | null;
}

// ─── EDIT-037 — Knowledge Articles ─────────────────────────────────────────
export type KnowledgeCategory = "moliya" | "sud_kassi" | "kurs" | "umumiy" | "audit_insight";

export interface KnowledgeArticleListItem {
  id: string;
  title: string;
  category: KnowledgeCategory | string;
  tags: string[];
  isPublished: boolean;
  sourceAudioId: string | null;
  authorManagerId: string | null;
  viewCount: number;
  createdAt: string;
  updatedAt: string;
  author: { id: string; name: string; role: string } | null;
}

export interface KnowledgeArticle extends KnowledgeArticleListItem {
  content: string;
  companyId?: string;
}
