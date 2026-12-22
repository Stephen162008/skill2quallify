import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import {
  LandingPage,
  AboutPage,
  HowItWorksPage,
  FaqPage,
  ContactHelpPage,
  PrivacyPolicyPage,
  TermsPage,
} from './pages/PublicPages';
import { RegisterPage, LoginPage } from './pages/AuthPages';
import { CandidateDashboardPage } from './pages/CandidateDashboardPage';
import { ExperienceWizardPage } from './pages/ExperienceWizardPage';
import {
  MyExperiencePage,
  MyDocumentsPage,
  SkillsIdentifiedPage,
  QualificationOptionsPage,
  MyProfilePage,
} from './pages/CandidateManagementPages';

function ProtectedCandidateRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#54646E' }}>
        Loading Skill2Qualify...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Pages */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/how-it-works" element={<HowItWorksPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/faqs" element={<FaqPage />} />
          <Route path="/contact" element={<ContactHelpPage />} />
          <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
          <Route path="/terms" element={<TermsPage />} />

          {/* Protected Candidate Pages */}
          <Route path="/dashboard" element={<ProtectedCandidateRoute><CandidateDashboardPage /></ProtectedCandidateRoute>} />
          <Route path="/dashboard/experience" element={<ProtectedCandidateRoute><MyExperiencePage /></ProtectedCandidateRoute>} />
          <Route path="/dashboard/add-experience" element={<ProtectedCandidateRoute><ExperienceWizardPage /></ProtectedCandidateRoute>} />
          <Route path="/dashboard/edit-experience/:id" element={<ProtectedCandidateRoute><ExperienceWizardPage /></ProtectedCandidateRoute>} />
          <Route path="/dashboard/documents" element={<ProtectedCandidateRoute><MyDocumentsPage /></ProtectedCandidateRoute>} />
          <Route path="/dashboard/skills" element={<ProtectedCandidateRoute><SkillsIdentifiedPage /></ProtectedCandidateRoute>} />
          <Route path="/dashboard/qualifications" element={<ProtectedCandidateRoute><QualificationOptionsPage /></ProtectedCandidateRoute>} />
          <Route path="/dashboard/profile" element={<ProtectedCandidateRoute><MyProfilePage /></ProtectedCandidateRoute>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
