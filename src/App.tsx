import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { RoleProtectedRoute } from './components/RoleProtectedRoute';
import { LandingPage } from './pages/LandingPage';
import {
  AboutPage,
  HowItWorksPage,
  PublicQualificationsPage,
  FaqPage,
  ContactHelpPage,
  PrivacyPolicyPage,
  TermsPage,
} from './pages/PublicInfoPages';
import { LoginPage } from './pages/LoginPage';
import { CandidateLoginPage, CandidateSignupPage } from './pages/auth/CandidateAuthPages';
import { AssessorLoginPage, AssessorSignupPage } from './pages/auth/AssessorAuthPages';
import { AdminLoginPage } from './pages/auth/AdminLoginPage';
import { ForgotPasswordPage, ResetPasswordPage } from './pages/auth/PasswordResetPages';
import { CandidatePortal } from './pages/candidate/CandidatePortal';
import { AssessorPortal } from './pages/assessor/AssessorPortal';
import { AssessmentWorkspace } from './pages/AssessmentWorkspace';
import { CompetencyProfilePage } from './pages/CompetencyProfilePage';
import { AdminPortal } from './pages/admin/AdminGovernanceAndPortal';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/how-it-works" element={<HowItWorksPage />} />
          <Route path="/qualifications" element={<PublicQualificationsPage />} />
          <Route path="/faqs" element={<FaqPage />} />
          <Route path="/contact" element={<ContactHelpPage />} />
          <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
          <Route path="/terms" element={<TermsPage />} />

          {/* Role selector & role-specific auth routes (NO public /signup/admin route) */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/login/candidate" element={<CandidateLoginPage />} />
          <Route path="/signup/candidate" element={<CandidateSignupPage />} />
          <Route path="/login/assessor" element={<AssessorLoginPage />} />
          <Route path="/signup/assessor" element={<AssessorSignupPage />} />
          <Route path="/login/admin" element={<AdminLoginPage />} />

          {/* Shared password reset flow */}
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Role-protected workspaces */}
          <Route
            path="/candidate/*"
            element={
              <RoleProtectedRoute allowedRoles={['candidate']}>
                <CandidatePortal />
              </RoleProtectedRoute>
            }
          />
          <Route
            path="/assessor"
            element={
              <RoleProtectedRoute allowedRoles={['assessor']}>
                <AssessorPortal />
              </RoleProtectedRoute>
            }
          />
          <Route
            path="/assessor/assessment/:assessmentId"
            element={
              <RoleProtectedRoute allowedRoles={['assessor']}>
                <AssessmentWorkspace />
              </RoleProtectedRoute>
            }
          />
          <Route
            path="/profile/:assessmentId"
            element={
              <RoleProtectedRoute allowedRoles={['candidate', 'assessor', 'admin']}>
                <CompetencyProfilePage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path="/admin/*"
            element={
              <RoleProtectedRoute allowedRoles={['admin']}>
                <AdminPortal />
              </RoleProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
