import React from "react";
import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../store/authStore";
import MainLayout from "../components/layout/MainLayout";
import LoginPage from "../pages/auth/LoginPage";
import Skeleton from "../components/ui/Skeleton";

// Default landing: Sotuv (admin/ROP), Audio (sotuvchi)
const RoleBasedIndex: React.FC = () => {
  const { userRole, managerUser } = useAuth();
  const role = userRole === "company" ? "admin" : (managerUser?.role || "sotuvchi");
  if (role === "sotuvchi") return <Navigate to="/audio" replace />;
  return <Navigate to="/sales" replace />;
};

// Direct imports — no lazy loading, no double skeleton
import SalesPage from "../pages/sales/SalesPage";
import SalesLeadsListPage from "../pages/sales/SalesLeadsListPage";
import SalesTasksListPage from "../pages/sales/SalesTasksListPage";
import LessonsMapPage from "../pages/lessons/LessonsMapPage";
import CustdevListPage from "../pages/custdev/CustdevListPage";
import CustdevDetailPage from "../pages/custdev/CustdevDetailPage";
import CustdevInterviewPage from "../pages/custdev/CustdevInterviewPage";
import LessonDetailPage from "../pages/lessons/LessonDetailPage";
import ManagerCourseModulesPage from "../pages/lessons/ManagerCourseModulesPage";
import ManagerModuleMapPage from "../pages/lessons/ManagerModuleMapPage";
import AdminLessonsPage from "../pages/lessons/AdminLessonsPage";
import AdminCourseDetailPage from "../pages/lessons/AdminCourseDetailPage";
import AdminModuleDetailPage from "../pages/lessons/AdminModuleDetailPage";
import AdminLessonDetailPage from "../pages/lessons/AdminLessonDetailPage";
import AdminLessonUploadPage from "../pages/lessons/AdminLessonUploadPage";
import AuditPage from "../pages/audit/AuditPage";
import ClientsPage from "../pages/clients/ClientsPage";
import ClientDetailPage from "../pages/clients/ClientDetailPage";
import RatingPage from "../pages/rating/RatingPage";
import SummariesPage from "../pages/summaries/SummariesPage";
import AudioFilesPage from "../pages/audio/AudioFilesPage";
import AudioUploadPage from "../pages/audio/AudioUploadPage";
import AudioDetailPage from "../pages/audio/AudioDetailPage";
import TranscriptionPage from "../pages/audio/TranscriptionPage";
import ProfilePage from "../pages/profile/ProfilePage";
import AiTrainingPage from "../pages/ai-training/AiTrainingPage";
import AiTrainingDetailPage from "../pages/ai-training/AiTrainingDetailPage";
import ManagersPage from "../pages/managers/ManagersPage";
import ManagerDetailPage from "../pages/managers/ManagerDetailPage";
import FunnelsPage from "../pages/funnels/FunnelsPage";
import FunnelDetailPage from "../pages/funnels/FunnelDetailPage";
import PodcastPage from "../pages/podcast/PodcastPage";
import CreateManagerPage from "../pages/managers/CreateManagerPage";
import EditManagerPage from "../pages/managers/EditManagerPage";
import ManagerVideoDetailPage from "../pages/videos/ManagerVideoDetailPage";
import PracticePage from "../pages/practice/PracticePage";
import BenchmarkPage from "../pages/benchmark/BenchmarkPage";
import RivalsPage from "../pages/rivals/RivalsPage";
import DesignSystemPage from "../pages/design-system/DesignSystemPage";
import ScriptsPage from "../pages/scripts/ScriptsPage";
import ScenarioPage from "../pages/scenario/ScenarioPage";
import VoronkalarPage from "../pages/voronka/VoronkalarPage";
import VoronkaDetailPage from "../pages/voronka/VoronkaDetailPage";
import CoachPage from "../pages/coach/CoachPage";
import ExamHomePage from "../pages/exam/ExamHomePage";
import ExamSessionPage from "../pages/exam/ExamSessionPage";
import ExamResultPage from "../pages/exam/ExamResultPage";
import CompanyTestPage from "../pages/exam/CompanyTestPage";
// Bosqich 2+3 yangi sahifalar
import LeadJourneyPage from "../pages/leads/LeadJourneyPage";
import ObjectionLibraryPage from "../pages/knowledge/ObjectionLibraryPage";
import TrackersPage from "../pages/knowledge/TrackersPage";
import KnowledgePage from "../pages/knowledge/KnowledgePage";
import TrainingPage from "../pages/training/TrainingPage";
import PlaylistsPage from "../pages/playlists/PlaylistsPage";
import SearchPage from "../pages/search/SearchPage";
import AttendancePage from "../pages/attendance/AttendancePage";
import WorkControlPage from "../pages/work-control/WorkControlPage";
import JarimaPage from "../pages/jarima/JarimaPage";
import AuditTemplatesPage from "../pages/admin/AuditTemplatesPage";
import KpiPage from "../pages/kpi/KpiPage";
// EDIT-028 — Followup tasklari (alohida sahifa, sidebar'dan kirish uchun)
import FollowupPage from "../pages/followup/FollowupPage";
// EDIT-038 — Konsultant tariflar (admin uchun)
import TariffsPage from "../pages/admin/TariffsPage";
// EDIT-039 — Ofis viloyatlari va geo taklif
import OfficeRegionsPage from "../pages/admin/OfficeRegionsPage";
// EDIT-041 — Manager AmoCRM bog'lanish statusi
import ManagersAmoCRMStatusPage from "../pages/managers/ManagersAmoCRMStatusPage";

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-primary flex items-center justify-center">
        <Skeleton className="w-12 h-12" rounded="xl" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

// Hybrid layout — autentifikatsiya bo'lsa MainLayout (sidebar bilan), bo'lmasa
// raw page. Audio detail va transcription public sharing uchun ishlatiladi.
const HybridLayout: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="min-h-screen bg-primary flex items-center justify-center">
        <Skeleton className="w-12 h-12" rounded="xl" />
      </div>
    );
  }
  if (isAuthenticated) {
    return <MainLayout />;
  }
  // Public mode — sidebarsiz, to'g'ridan-to'g'ri page render
  return <Outlet />;
};

const PublicRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-primary flex items-center justify-center">
        <Skeleton className="w-12 h-12" rounded="xl" />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

const AppRouter: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            <PublicRoute>
              <LoginPage />
            </PublicRoute>
          }
        />

        <Route
          element={
            <ProtectedRoute>
              <MainLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<RoleBasedIndex />} />
          <Route path="sales" element={<SalesPage />} />
          <Route path="audit" element={<AuditPage />} />
          <Route path="clients" element={<ClientsPage />} />
          <Route path="clients/:id" element={<ClientDetailPage />} />
          <Route path="rating" element={<RatingPage />} />
          <Route path="summaries" element={<SummariesPage />} />
          <Route path="audio" element={<AudioFilesPage />} />
          <Route path="audio/upload" element={<AudioUploadPage />} />
          <Route path="scripts" element={<ScriptsPage />} />
          <Route path="scenario" element={<ScenarioPage />} />
          <Route path="managers" element={<ManagersPage />} />
          <Route path="managers/:managerId/detail" element={<ManagerDetailPage />} />
          <Route path="funnels" element={<FunnelsPage />} />
          <Route path="funnels/:pipelineId" element={<FunnelDetailPage />} />
          <Route path="managers/create" element={<CreateManagerPage />} />
          <Route path="managers/:id/edit" element={<EditManagerPage />} />
          <Route path="attendance" element={<AttendancePage />} />
          <Route path="work-control" element={<WorkControlPage />} />
          <Route path="jarima" element={<JarimaPage />} />
          <Route path="kpi" element={<KpiPage />} />
          <Route path="admin/audit-templates" element={<AuditTemplatesPage />} />
          {/* EDIT-038 — Konsultant Tariflar (admin uchun) */}
          <Route path="admin/tariffs" element={<TariffsPage />} />
          {/* EDIT-039 — Ofis viloyatlari va geo taklif */}
          <Route path="admin/office-regions" element={<OfficeRegionsPage />} />
          {/* EDIT-041 — Manager AmoCRM bog'lanish statusi */}
          <Route path="managers/amocrm-status" element={<ManagersAmoCRMStatusPage />} />
          <Route path="practice/:managerId" element={<PracticePage />} />
          <Route path="benchmark" element={<BenchmarkPage />} />
          <Route path="ai-training" element={<AiTrainingPage />} />
          <Route path="ai-training/:id" element={<AiTrainingDetailPage />} />
          <Route path="rivals" element={<RivalsPage />} />
          <Route path="design-system" element={<DesignSystemPage />} />
          <Route path="voronka" element={<VoronkalarPage />} />
          <Route path="voronka/:name" element={<VoronkaDetailPage />} />
          {/* EDIT-028 — Followup tasklari (sidebar'dan kirish) */}
          <Route path="followup" element={<FollowupPage />} />
          <Route path="exam" element={<ExamHomePage />} />
          <Route path="exam/company-test" element={<CompanyTestPage />} />
          <Route path="exam/result/:id" element={<ExamResultPage />} />
          <Route path="profile" element={<ProfilePage />} />

          {/* Bosqich 2+3 */}
          <Route path="leads/:leadId" element={<LeadJourneyPage />} />
          <Route path="knowledge/objections" element={<ObjectionLibraryPage />} />
          <Route path="knowledge/trackers" element={<TrackersPage />} />
          <Route path="knowledge/articles" element={<KnowledgePage />} />
          <Route path="knowledge" element={<KnowledgePage />} />
          <Route path="training" element={<TrainingPage />} />
          <Route path="playlists" element={<PlaylistsPage />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="manager-videos/:videoId" element={<ManagerVideoDetailPage />} />
          <Route path="sales/leads/:kind" element={<SalesLeadsListPage />} />
          <Route path="sales/tasks/:kind" element={<SalesTasksListPage />} />
          <Route path="lessons" element={<LessonsMapPage />} />
          <Route path="lessons/:lessonId" element={<LessonDetailPage />} />
          <Route path="lessons/courses/:courseId" element={<ManagerCourseModulesPage />} />
          <Route path="lessons/modules/:moduleId" element={<ManagerModuleMapPage />} />
          <Route path="admin/lessons" element={<AdminLessonsPage />} />
          <Route path="admin/lessons/courses/:courseId" element={<AdminCourseDetailPage />} />
          <Route path="admin/lessons/modules/:moduleId" element={<AdminModuleDetailPage />} />
          <Route path="admin/lessons/:lessonId" element={<AdminLessonDetailPage />} />
          <Route path="admin/lessons/upload" element={<AdminLessonUploadPage />} />
          <Route path="custdev" element={<CustdevListPage />} />
          <Route path="custdev/:id" element={<CustdevDetailPage />} />
          <Route path="custdev/:id/interviews/:iid" element={<CustdevInterviewPage />} />

        </Route>

        {/* Audio detail va transcription — login bilan ham, public sharing
            uchun login'siz ham ochiladi. UI bir xil. */}
        <Route element={<HybridLayout />}>
          <Route path="/audio/:id" element={<AudioDetailPage />} />
          <Route path="/audio/:id/transcription" element={<TranscriptionPage />} />
        </Route>

        {/* Podcast — public, login talab qilmaydi */}
        <Route path="/podcast" element={<PodcastPage />} />

        {/* Exam session — fullscreen, MainLayout'siz */}
        <Route
          path="/exam/session/:id"
          element={
            <ProtectedRoute>
              <ExamSessionPage />
            </ProtectedRoute>
          }
        />

        {/* AI Chat — alohida fullscreen sahifa */}
        <Route
          path="/coach"
          element={
            <ProtectedRoute>
              <CoachPage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
};

export default AppRouter;
