import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { CandidateDashboard } from './pages/CandidateDashboard';
import { AssessorDashboard } from './pages/AssessorDashboard';
import { AssessmentWorkspace } from './pages/AssessmentWorkspace';
import { CompetencyProfilePage } from './pages/CompetencyProfilePage';
import { AdminDashboard } from './pages/AdminDashboard';
import type { UserRole } from './types/database';

function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}) {
  const { profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center text-[14px] text-[#4B5565]">
        Loading SkillBridge...
      </div>
    );
  }

  if (!profile) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(profile.role)) {
    const home =
      profile.role === 'admin'
        ? '/admin'
        : profile.role === 'assessor'
        ? '/assessor'
        : '/candidate';
    return (
      <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-4">
        <div className="max-w-md bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-3">
          <h1 className="text-[18px] font-medium text-[#111827]">Access restricted</h1>
          <p className="text-[14px] text-[#4B5565]">
            Your account role ({profile.role}) does not have permission to open this workspace.
          </p>
          <Link
            to={home}
            className="inline-flex h-9 px-4 rounded-[8px] bg-[#1E40AF] text-white text-[13px] font-medium items-center"
          >
            Return to your dashboard
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/candidate"
            element={
              <ProtectedRoute allowedRoles={['candidate']}>
                <CandidateDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/assessor"
            element={
              <ProtectedRoute allowedRoles={['assessor']}>
                <AssessorDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/assessor/assessment/:assessmentId"
            element={
              <ProtectedRoute allowedRoles={['assessor']}>
                <AssessmentWorkspace />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile/:assessmentId"
            element={
              <ProtectedRoute allowedRoles={['candidate', 'assessor', 'admin']}>
                <CompetencyProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
