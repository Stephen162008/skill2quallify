import React from 'react';
import { Navigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types/database';
import { AwaitingApprovalCard } from './AuthShell';

interface RoleProtectedRouteProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

function getLoginPathForRoles(allowedRoles: UserRole[]): string {
  if (allowedRoles.length === 1) {
    if (allowedRoles[0] === 'candidate') return '/login/candidate';
    if (allowedRoles[0] === 'assessor') return '/login/assessor';
    if (allowedRoles[0] === 'admin') return '/login/admin';
    if (allowedRoles[0] === 'awarding_body') return '/login/ab';
    if (allowedRoles[0] === 'assessment_agency') return '/login/aa';
  }
  return '/login';
}

export function RoleProtectedRoute({ allowedRoles, children }: RoleProtectedRouteProps) {
  const { profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center text-[14px] text-[#4B5565]">
        Loading Skill2Qualify...
      </div>
    );
  }

  if (!profile) {
    return <Navigate to={getLoginPathForRoles(allowedRoles)} replace />;
  }

  if (!allowedRoles.includes(profile.role)) {
    const home =
      profile.role === 'admin'
        ? '/admin'
        : profile.role === 'assessor'
        ? '/assessor'
        : profile.role === 'awarding_body'
        ? '/ab'
        : profile.role === 'assessment_agency'
        ? '/aa'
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

  // Assessor must be verified & active (not pending_verification or disabled)
  if (
    profile.role === 'assessor' &&
    (!profile.assessor_approved || profile.account_status !== 'active')
  ) {
    return <AwaitingApprovalCard profile={profile} />;
  }

  return <>{children}</>;
}
