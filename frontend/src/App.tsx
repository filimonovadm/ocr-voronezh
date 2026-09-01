import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Suspense, lazy, useEffect } from "react";
import { useAuthStore } from "@/store/auth";
import { ConsentGate } from "@/components/ConsentGate";
import { MobileShell } from "@/components/layout/MobileShell";
import { LoginPage } from "@/pages/LoginPage";
import { SchedulePage } from "@/pages/SchedulePage";

const RegisterPage = lazy(() => import("@/pages/RegisterPage").then((m) => ({ default: m.RegisterPage })));
const SessionDetailPage = lazy(() =>
  import("@/pages/SessionDetailPage").then((m) => ({ default: m.SessionDetailPage })),
);
const TrainersPage = lazy(() => import("@/pages/TrainersPage").then((m) => ({ default: m.TrainersPage })));
const TrainerProfilePage = lazy(() =>
  import("@/pages/TrainerProfilePage").then((m) => ({ default: m.TrainerProfilePage })),
);
const ProfilePage = lazy(() => import("@/pages/ProfilePage").then((m) => ({ default: m.ProfilePage })));
const NewsPage = lazy(() => import("@/pages/NewsPage").then((m) => ({ default: m.NewsPage })));
const NewsDetailPage = lazy(() => import("@/pages/NewsDetailPage").then((m) => ({ default: m.NewsDetailPage })));
const AdminDashboard = lazy(() =>
  import("@/pages/admin/AdminDashboard").then((m) => ({ default: m.AdminDashboard })),
);
const CreateSessionPage = lazy(() =>
  import("@/pages/admin/CreateSessionPage").then((m) => ({ default: m.CreateSessionPage })),
);
const EditSessionPage = lazy(() =>
  import("@/pages/admin/EditSessionPage").then((m) => ({ default: m.EditSessionPage })),
);
const CreateTrainerPage = lazy(() =>
  import("@/pages/admin/CreateTrainerPage").then((m) => ({ default: m.CreateTrainerPage })),
);
const EditTrainerPage = lazy(() =>
  import("@/pages/admin/EditTrainerPage").then((m) => ({ default: m.EditTrainerPage })),
);
const AdminTrainersPage = lazy(() =>
  import("@/pages/admin/AdminTrainersPage").then((m) => ({ default: m.AdminTrainersPage })),
);
const CreateNewsPage = lazy(() =>
  import("@/pages/admin/CreateNewsPage").then((m) => ({ default: m.CreateNewsPage })),
);
const EditNewsPage = lazy(() =>
  import("@/pages/EditNewsPage").then((m) => ({ default: m.EditNewsPage })),
);
const TrainerDashboard = lazy(() =>
  import("@/pages/TrainerDashboard").then((m) => ({ default: m.TrainerDashboard })),
);
const TrainerParticipantsPage = lazy(() =>
  import("@/pages/TrainerParticipantsPage").then((m) => ({ default: m.TrainerParticipantsPage })),
);
const NotificationsPage = lazy(() =>
  import("@/pages/NotificationsPage").then((m) => ({ default: m.NotificationsPage })),
);
const InfoPage = lazy(() => import("@/pages/InfoPage").then((m) => ({ default: m.InfoPage })));
const RulesPage = lazy(() => import("@/pages/RulesPage").then((m) => ({ default: m.RulesPage })));
const LegalDocumentPage = lazy(() =>
  import("@/pages/LegalDocumentPage").then((m) => ({ default: m.LegalDocumentPage })),
);

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isHydrating } = useAuthStore();
  if (isHydrating) return <FullScreenLoader />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user, isHydrating } = useAuthStore();
  if (isHydrating) return <FullScreenLoader />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.role !== "admin") return <Navigate to="/schedule" replace />;
  return <>{children}</>;
}

function RequireTrainer({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user, isHydrating } = useAuthStore();
  if (isHydrating) return <FullScreenLoader />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.role !== "trainer" && user?.role !== "admin")
    return <Navigate to="/schedule" replace />;
  return <>{children}</>;
}

function RequireTrainerOrAdmin({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user, isHydrating } = useAuthStore();
  if (isHydrating) return <FullScreenLoader />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.role !== "trainer" && user?.role !== "admin")
    return <Navigate to="/schedule" replace />;
  return <>{children}</>;
}

function FullScreenLoader() {
  return (
    <div className="mobile-shell flex items-center justify-center min-h-screen">
      <div className="relative">
        <div className="absolute inset-0 bg-gradient-primary blur-2xl opacity-50 rounded-full" />
        <div className="relative h-12 w-12 rounded-full border-4 border-surface-border border-t-primary animate-spin" />
      </div>
    </div>
  );
}

function RouteFallback() {
  return (
    <div className="page-pad flex items-center justify-center min-h-[60vh]">
      <div className="h-10 w-10 rounded-full border-4 border-surface-border border-t-primary animate-spin" />
    </div>
  );
}

export function App() {
  const { isAuthenticated, isHydrating, logout, token, refreshMe, loginWithToken, user } =
    useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const onResize = () => {
      document.documentElement.style.setProperty("--vh", `${window.innerHeight * 0.01}px`);
    };
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const hash = window.location.hash;
    const tokenMatch = hash.match(/[?&]token=([^&]+)/);
    if (tokenMatch) {
      loginWithToken(tokenMatch[1]).then(() => {
        window.location.hash = "#/schedule";
      });
      return;
    }
    if (token && !isHydrating) {
      refreshMe();
    }
  }, [token, isHydrating, refreshMe, loginWithToken]);

  useEffect(() => {
    const handleUnauthorized = () => {
      logout();
      navigate("/login", { replace: true });
    };
    window.addEventListener("hl:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("hl:unauthorized", handleUnauthorized);
  }, [logout, navigate]);

  useEffect(() => {
    const handleRoleStale = () => {
      refreshMe();
    };
    window.addEventListener("hl:role-stale", handleRoleStale);
    return () => window.removeEventListener("hl:role-stale", handleRoleStale);
  }, [refreshMe]);

  if (isHydrating) return <FullScreenLoader />;

  // Гейт стоит до <Routes>: OAuth-редирект и логин по паролю приходят разными
  // путями, общий у них только разрешившийся /auth/me. Исключение для /legal/*
  // снимать нельзя — иначе документ, который просят подписать, не прочитать.
  const needsConsent = isAuthenticated && (user?.consents_required?.length ?? 0) > 0;
  if (needsConsent && !location.pathname.startsWith("/legal/")) {
    return <ConsentGate />;
  }

  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<MobileShell />}>
          <Route index element={<Navigate to="/schedule" replace />} />
          <Route path="login" element={isAuthenticated ? <Navigate to="/schedule" replace /> : <LoginPage />} />
          <Route path="register" element={isAuthenticated ? <Navigate to="/schedule" replace /> : <RegisterPage />} />
          <Route path="schedule" element={<SchedulePage />} />
          <Route path="schedule/:id" element={<SessionDetailPage />} />
          <Route path="trainers" element={<TrainersPage />} />
          <Route path="trainers/:id" element={<TrainerProfilePage />} />
          <Route path="news" element={<NewsPage />} />
          <Route
            path="news/new"
            element={
              <RequireTrainerOrAdmin>
                <CreateNewsPage />
              </RequireTrainerOrAdmin>
            }
          />
          <Route
            path="news/:id/edit"
            element={
              <RequireTrainerOrAdmin>
                <EditNewsPage />
              </RequireTrainerOrAdmin>
            }
          />
          <Route path="news/:id" element={<NewsDetailPage />} />
          <Route path="info" element={<InfoPage />} />
          <Route path="rules" element={<RulesPage />} />
          <Route path="legal/:code" element={<LegalDocumentPage />} />
          <Route path="legal/:code/:version" element={<LegalDocumentPage />} />
          <Route
            path="profile"
            element={
              <RequireAuth>
                <ProfilePage />
              </RequireAuth>
            }
          />
          <Route
            path="notifications"
            element={
              <RequireAuth>
                <NotificationsPage />
              </RequireAuth>
            }
          />
        </Route>

        <Route
          path="/admin"
          element={
            <RequireAdmin>
              <MobileShell />
            </RequireAdmin>
          }
        >
          <Route index element={<AdminDashboard />} />
          <Route path="trainers/new" element={<CreateTrainerPage />} />
          <Route path="trainers/:id/edit" element={<EditTrainerPage />} />
          <Route path="trainers" element={<AdminTrainersPage />} />
          <Route path="news/new" element={<CreateNewsPage />} />
        </Route>

        <Route
          path="/trainer-area"
          element={
            <RequireTrainerOrAdmin>
              <MobileShell />
            </RequireTrainerOrAdmin>
          }
        >
          <Route path="sessions/new" element={<CreateSessionPage />} />
          <Route path="sessions/:id/edit" element={<EditSessionPage />} />
        </Route>

        <Route
          path="/trainer"
          element={
            <RequireTrainer>
              <MobileShell />
            </RequireTrainer>
          }
        >
          <Route index element={<TrainerDashboard />} />
          <Route path="sessions/:id/participants" element={<TrainerParticipantsPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/schedule" replace />} />
      </Routes>
    </Suspense>
  );
}
