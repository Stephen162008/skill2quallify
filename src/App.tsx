import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { RoleProtectedRoute } from './components/RoleProtectedRoute';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { CandidateLoginPage, CandidateSignupPage } from './pages/auth/CandidateAuthPages';
import { AssessorLoginPage, AssessorSignupPage } from './pages/auth/AssessorAuthPages';
import { AdminLoginPage } from './pages/auth/AdminLoginPage';
import { AwardingBodyLoginPage, AssessmentAgencyLoginPage } from './pages/auth/OrgAuthPages';
import { ForgotPasswordPage, ResetPasswordPage } from './pages/auth/PasswordResetPages';

// Route-level code splitting for heavy portals, workspaces, and secondary info pages
const AboutPage = lazy(() =>
  import('./pages/PublicInfoPages').then((m) => ({ default: m.AboutPage }))
);
const HowItWorksPage = lazy(() =>
  import('./pages/PublicInfoPages').then((m) => ({ default: m.HowItWorksPage }))
);
const PublicQualificationsPage = lazy(() =>
  import('./pages/PublicInfoPages').then((m) => ({ default: m.PublicQualificationsPage }))
);
const FaqPage = lazy(() =>
  import('./pages/PublicInfoPages').then((m) => ({ default: m.FaqPage }))
);
const ContactHelpPage = lazy(() =>
  import('./pages/PublicInfoPages').then((m) => ({ default: m.ContactHelpPage }))
);
const PrivacyPolicyPage = lazy(() =>
  import('./pages/PublicInfoPages').then((m) => ({ default: m.PrivacyPolicyPage }))
);
const TermsPage = lazy(() =>
  import('./pages/PublicInfoPages').then((m) => ({ default: m.TermsPage }))
);

const CandidatePortal = lazy(() =>
  import('./pages/candidate/CandidatePortal').then((m) => ({ default: m.CandidatePortal }))
);
const AssessorPortal = lazy(() =>
  import('./pages/assessor/AssessorPortal').then((m) => ({ default: m.AssessorPortal }))
);
const AssessmentWorkspace = lazy(() =>
  import('./pages/AssessmentWorkspace').then((m) => ({ default: m.AssessmentWorkspace }))
);
const CompetencyProfilePage = lazy(() =>
  import('./pages/CompetencyProfilePage').then((m) => ({ default: m.CompetencyProfilePage }))
);
const AdminPortal = lazy(() =>
  import('./pages/admin/AdminGovernanceAndPortal').then((m) => ({ default: m.AdminPortal }))
);
const AwardingBodyPortal = lazy(() =>
  import('./pages/ab/AwardingBodyPortal').then((m) => ({ default: m.AwardingBodyPortal }))
);
const AssessmentAgencyPortal = lazy(() =>
  import('./pages/aa/AssessmentAgencyPortal').then((m) => ({ default: m.AssessmentAgencyPortal }))
);

function PageLoader() {
  return (
    <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-6">
      <div className="text-[14px] text-[#475569]">Loading page...</div>
    </div>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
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
            <Route path="/login/ab" element={<AwardingBodyLoginPage />} />
            <Route path="/login/aa" element={<AssessmentAgencyLoginPage />} />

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
                <RoleProtectedRoute allowedRoles={['candidate', 'assessor', 'admin', 'awarding_body', 'assessment_agency']}>
                  <CompetencyProfilePage />
                </RoleProtectedRoute>
              }
            />
            <Route
              path="/ab/*"
              element={
                <RoleProtectedRoute allowedRoles={['awarding_body']}>
                  <AwardingBodyPortal />
                </RoleProtectedRoute>
              }
            />
            <Route
              path="/aa/*"
              element={
                <RoleProtectedRoute allowedRoles={['assessment_agency']}>
                  <AssessmentAgencyPortal />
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
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
