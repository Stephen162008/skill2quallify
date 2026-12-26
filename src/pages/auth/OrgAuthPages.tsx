import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, WifiOff } from 'lucide-react';
import { AuthShell, PasswordInput } from '../../components/AuthShell';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

function OrgPortalLogin({
  expectedRole,
  portalLabel,
  title,
  subtitle,
  homePath,
}: {
  expectedRole: 'awarding_body' | 'assessment_agency';
  portalLabel: string;
  title: string;
  subtitle: string;
  homePath: string;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { profile, isOnline, refreshProfile, signOut } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (profile?.role === expectedRole && profile.account_status !== 'disabled') {
      navigate(homePath, { replace: true });
    }
  }, [profile, expectedRole, homePath, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isSupabaseConfigured) {
      setError('Supabase environment variables are not configured.');
      return;
    }
    if (!isOnline) {
      setError('Organisation portal login requires an internet connection.');
      return;
    }
    setSubmitting(true);
    try {
      const { data, error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInErr) throw signInErr;
      if (!data.user) throw new Error('Sign in succeeded but no user profile was returned.');

      const loaded = await refreshProfile(data.user.id);
      if (!loaded || loaded.role !== expectedRole) {
        await signOut();
        throw new Error('Invalid login credentials or account not authorised for this organisation portal.');
      }
      if (loaded.account_status === 'disabled') {
        await signOut();
        throw new Error('This organisation account is currently suspended or inactive.');
      }
      navigate(homePath, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell portalLabel={portalLabel} title={title} subtitle={subtitle}>
      {!isOnline && (
        <div className="mb-4 p-3 rounded-[8px] bg-[#FFFBEB] border border-[#FDE68A] text-[13px] text-[#92400E] flex items-start gap-2">
          <WifiOff className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
          <span>You are offline. Organisation portal login requires internet connectivity.</span>
        </div>
      )}

      {error && (
        <div className="mb-4 p-3 rounded-[8px] bg-[#FEF2F2] border border-[#FECACA] text-[13px] text-[#B91C1C] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="org-email" className="block text-[13px] font-medium text-[#111827] mb-1">
            Authorised email
          </label>
          <input
            id="org-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="coordinator@organisation.org"
            className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="org-password" className="block text-[13px] font-medium text-[#111827]">
              Password
            </label>
            <Link to="/forgot-password" className="text-[12px] text-[#1E40AF] hover:underline">
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="org-password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
            className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || !isOnline}
          className="w-full h-10 rounded-[8px] bg-[#0B2545] hover:bg-[#163A66] disabled:opacity-50 text-white text-[14px] font-medium transition-colors"
        >
          {submitting ? 'Signing in...' : `Sign in to ${portalLabel}`}
        </button>
      </form>

      <div className="mt-4 text-center text-[12px] text-[#64748B]">
        Organisation accounts are provisioned and verified by the Platform Administrator.
      </div>
    </AuthShell>
  );
}

export function AwardingBodyLoginPage() {
  return (
    <OrgPortalLogin
      expectedRole="awarding_body"
      portalLabel="Awarding Body portal"
      title="Awarding Body sign in"
      subtitle="Review NOS/PC assessment reports, manage authorised qualifications, and record official certification decisions."
      homePath="/ab"
    />
  );
}

export function AssessmentAgencyLoginPage() {
  return (
    <OrgPortalLogin
      expectedRole="assessment_agency"
      portalLabel="Assessment Agency portal"
      title="Assessment Agency sign in"
      subtitle="Manage your assessor network, schedule practical assessments, and forward signed reports to Awarding Bodies."
      homePath="/aa"
    />
  );
}
