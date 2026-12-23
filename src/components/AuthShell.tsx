import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Clock, Eye, EyeOff, LogOut } from 'lucide-react';
import type { Profile } from '../types/database';
import { useAuth } from '../context/AuthContext';

export function validateStrongPassword(password: string): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include at least one uppercase letter.';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include at least one lowercase letter.';
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must include at least one number.';
  }
  return null;
}

export function PasswordInput({
  className = '',
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        className={`${className} pr-10`.trim()}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        title={visible ? 'Hide password' : 'Show password'}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#111827] transition-colors"
      >
        {visible ? (
          <EyeOff className="w-4 h-4" strokeWidth={1.5} />
        ) : (
          <Eye className="w-4 h-4" strokeWidth={1.5} />
        )}
      </button>
    </div>
  );
}

interface AuthShellProps {
  portalLabel: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
  showSwitchPortal?: boolean;
}

export function AuthShell({
  portalLabel,
  title,
  subtitle,
  children,
  showSwitchPortal = true,
}: AuthShellProps) {
  return (
    <div className="min-h-screen bg-[#F5F7FA] flex flex-col justify-between">
      <header className="h-14 border-b border-[#111827]/10 bg-white">
        <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <Link
            to="/"
            className="flex items-center gap-2 text-[#111827] hover:text-[#1E40AF] transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-[#6B7487]" strokeWidth={1.5} />
            <span className="text-[14px]">Back to Skill2Qualify</span>
          </Link>
          {showSwitchPortal && (
            <Link
              to="/login"
              className="text-[13px] text-[#4B5565] hover:text-[#111827] transition-colors"
            >
              Switch portal
            </Link>
          )}
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-[460px]">
          <div className="bg-white rounded-[16px] border border-[#111827]/10 shadow-[0_2px_8px_rgba(0,0,0,0.04)] p-6 sm:p-8">
            <div className="flex items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-2.5">
                <img src="/logo.png" alt="Skill2Qualify" className="h-8 w-auto object-contain" />
              </div>
              <span className="px-2.5 py-0.5 rounded-[6px] bg-[#ECEFF4] text-[#4B5565] font-mono text-[12px]">
                {portalLabel}
              </span>
            </div>

            <h1 className="text-[20px] font-medium text-[#111827]">{title}</h1>
            <p className="text-[13px] text-[#4B5565] mt-1 leading-relaxed">{subtitle}</p>

            <div className="mt-5">{children}</div>
          </div>
        </div>
      </main>
    </div>
  );
}

export function AwaitingApprovalCard({ profile }: { profile: Profile }) {
  const { signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/login/assessor', { replace: true });
  };

  return (
    <AuthShell
      portalLabel="Assessor portal"
      title="Awaiting admin approval"
      subtitle="Your assessor registration has been received and is pending administrative verification."
    >
      <div className="space-y-4">
        <div className="p-4 rounded-[10px] bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] flex items-start gap-3">
          <Clock className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.5} />
          <div className="text-[13px] space-y-1">
            <div className="font-medium text-[#111827]">
              Status: {profile.account_status === 'disabled' ? 'Access disabled' : 'Pending verification'}
            </div>
            <p>
              An administrator must verify your Assessor Registration ID and approve your account before you can view candidates or conduct assessments.
            </p>
          </div>
        </div>

        <div className="p-4 rounded-[10px] bg-[#F5F7FA] border border-[#111827]/10 text-[13px] space-y-1.5">
          <div>
            <span className="text-[#6B7487]">Account: </span>
            <span className="font-medium text-[#111827]">{profile.full_name || profile.email}</span>
          </div>
          <div>
            <span className="text-[#6B7487]">Email: </span>
            <span className="text-[#111827]">{profile.email}</span>
          </div>
          {profile.assessor_reg_id && (
            <div>
              <span className="text-[#6B7487]">Registration ID: </span>
              <span className="font-mono text-[#111827]">{profile.assessor_reg_id}</span>
            </div>
          )}
          {profile.assessor_sector && (
            <div>
              <span className="text-[#6B7487]">Sector / Trade: </span>
              <span className="text-[#111827]">{profile.assessor_sector}</span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          className="w-full h-10 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#ECEFF4] text-[#111827] text-[14px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
        >
          <LogOut className="w-4 h-4 text-[#4B5565]" strokeWidth={1.5} />
          <span>Sign out</span>
        </button>
      </div>
    </AuthShell>
  );
}
