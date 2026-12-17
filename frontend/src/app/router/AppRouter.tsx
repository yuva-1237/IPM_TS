import React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "../providers/AuthProvider";
import { AppShell } from "../../components/layout/AppShell";
import { LoadingSkeleton } from "../../components/ui/DesignSystem";
import { LoginPage } from "../../features/auth/LoginPage";
import { ForgotPasswordPage } from "../../features/auth/ForgotPasswordPage";
import { MainDashboardPage } from "../../features/dashboard/MainDashboardPage";
import { RegisterPetitionPage } from "../../features/registration/RegisterPetitionPage";
import { PetitionListPage } from "../../features/petitions/PetitionListPage";
import { PetitionDetailsPage } from "../../features/petitions/PetitionDetailsPage";
import { DocumentReviewPage } from "../../features/documents/DocumentReviewPage";
import { AssignmentManagementPage } from "../../features/assignments/AssignmentManagementPage";
import { OfficialDashboardPage } from "../../features/officials/OfficialDashboardPage";
import { OfficialsOverviewPage } from "../../features/officials/OfficialsOverviewPage";
import { NotificationCentrePage } from "../../features/notifications/NotificationCentrePage";
import { ReportsAnalyticsPage } from "../../features/reports/ReportsAnalyticsPage";
import { UserManagementPage } from "../../features/settings/UserManagementPage";
import { CategoryManagementPage } from "../../features/settings/CategoryManagementPage";
import { SystemSettingsPage } from "../../features/settings/SystemSettingsPage";
import { ProfileSettingsPage } from "../../features/settings/ProfileSettingsPage";
import type { UserRole } from "../../types";

function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles?: UserRole[];
  children: React.ReactNode;
}) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="p-8">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <Navigate
        to={user.role === "concerned_official" ? "/official-dashboard" : "/dashboard"}
        replace
      />
    );
  }
  return <>{children}</>;
}

function HomeRedirect() {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <Navigate
      to={user.role === "concerned_official" ? "/official-dashboard" : "/dashboard"}
      replace
    />
  );
}

export function AppRouter() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/" element={<HomeRedirect />} />

      <Route
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute allowedRoles={["administrator", "office_staff"]}>
              <MainDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/official-dashboard"
          element={
            <ProtectedRoute allowedRoles={["concerned_official"]}>
              <OfficialDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/pending-actions"
          element={
            <ProtectedRoute allowedRoles={["concerned_official"]}>
              <OfficialDashboardPage pendingOnly />
            </ProtectedRoute>
          }
        />
        <Route
          path="/register"
          element={
            <ProtectedRoute allowedRoles={["administrator", "office_staff"]}>
              <RegisterPetitionPage />
            </ProtectedRoute>
          }
        />
        <Route path="/petitions" element={<PetitionListPage />} />
        <Route path="/petitions/:id" element={<PetitionDetailsPage />} />
        <Route
          path="/documents"
          element={
            <ProtectedRoute allowedRoles={["administrator", "office_staff"]}>
              <DocumentReviewPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/assignments"
          element={
            <ProtectedRoute allowedRoles={["administrator"]}>
              <AssignmentManagementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/officials"
          element={
            <ProtectedRoute allowedRoles={["administrator"]}>
              <OfficialsOverviewPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports"
          element={
            <ProtectedRoute allowedRoles={["administrator", "office_staff"]}>
              <ReportsAnalyticsPage />
            </ProtectedRoute>
          }
        />
        <Route path="/notifications" element={<NotificationCentrePage />} />
        <Route
          path="/users"
          element={
            <ProtectedRoute allowedRoles={["administrator"]}>
              <UserManagementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/categories"
          element={
            <ProtectedRoute allowedRoles={["administrator"]}>
              <CategoryManagementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedRoute allowedRoles={["administrator"]}>
              <SystemSettingsPage />
            </ProtectedRoute>
          }
        />
        <Route path="/profile" element={<ProfileSettingsPage />} />
      </Route>

      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  );
}
