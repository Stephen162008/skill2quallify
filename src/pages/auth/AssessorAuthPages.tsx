import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, WifiOff, Clock } from 'lucide-react';
import { AuthShell, AwaitingApprovalCard, PasswordInput, validateStrongPassword } from '../../components/AuthShell';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

const SECTORS = [
  'Electrical / Power',
  'Construction & Plumbing',
  'Electronics & Hardware',
  'Automotive & Mechanical',
  'Green Jobs / Solar',
  'Other Sector',
];

export function AssessorLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { profile, isOnline, refreshProfile, signOut } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (
      profile?.role === 'assessor' &&
      profile.assessor_approved &&
      profile.account_status === 'active'
    ) {
      navigate('/assessor', { replace: true });
    }
  }, [profile, navigate]);

  if (
    profile?.role === 'assessor' &&
    (!profile.assessor_approved || profile.account_status !== 'active')
  ) {
    return <AwaitingApprovalCard profile={profile} />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isSupabaseConfigured) {
      setError('Supabase environment variables are not configured.');
      return;
    }
    if (!isOnline) {
      setError('First-time assessor login requires an internet connection.');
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
      if (!loaded) {
        throw new Error('Could not load your assessor profile.');
      }
      if (loaded.role !== 'assessor') {
        await signOut();
        if (loaded.role === 'admin') {
          throw new Error('Invalid login credentials.');
        }
        throw new Error(
          `This account is registered as "${loaded.role}". Please sign in using the ${loaded.role} portal.`
        );
      }
      if (loaded.assessor_approved && loaded.account_status === 'active') {
        navigate('/assessor', { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assessor sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      portalLabel="Assessor portal"
      title="Assessor sign in"
      subtitle="Access your assigned candidates, practical checklists, and local AI workspace."
    >
      {!isOnline && (
        <div className="mb-4 p-3 rounded-[8px] bg-[#FFFBEB] border border-[#FDE68A] text-[13px] text-[#92400E] flex items-start gap-2">
          <WifiOff className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
          <span>You are offline. First-time login requires an internet connection.</span>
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
          <label htmlFor="assr-email" className="block text-[13px] font-medium text-[#111827] mb-1">
            Assessor email
          </label>
          <input
            id="assr-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="assessor@example.com"
            className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="assr-password" className="block text-[13px] font-medium text-[#111827]">
              Password
            </label>
            <Link to="/forgot-password" className="text-[12px] text-[#1E40AF] hover:underline">
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="assr-password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || !isOnline}
          className="w-full h-10 rounded-[8px] bg-[#111827] hover:bg-[#1F2937] disabled:opacity-50 text-white text-[14px] font-medium transition-colors"
        >
          {submitting ? 'Signing in...' : 'Sign in as assessor'}
        </button>
      </form>

      <div className="mt-5 text-center text-[13px] text-[#4B5565]">
        Need an assessor account?{' '}
        <Link to="/signup/assessor" className="text-[#1E40AF] font-medium hover:underline">
          Submit assessor registration
        </Link>
      </div>
    </AuthShell>
  );
}

export function AssessorSignupPage() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [regId, setRegId] = useState('');
  const [sector, setSector] = useState(SECTORS[0]);
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedPending, setSubmittedPending] = useState(false);

  const { isOnline } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isSupabaseConfigured) {
      setError('Supabase environment variables are not configured.');
      return;
    }
    if (!isOnline) {
      setError('Registration requires an internet connection.');
      return;
    }
    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (regId.trim().length < 3) {
      setError('Please enter your Assessor Registration ID.');
      return;
    }
    const pwErr = validateStrongPassword(password);
    if (pwErr) {
      setError(pwErr);
      return;
    }

    setSubmitting(true);
    try {
      const { data, error: signUpErr } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            requested_role: 'assessor',
            assessor_reg_id: regId.trim(),
            assessor_sector: sector,
          },
        },
      });
      if (signUpErr) throw signUpErr;

      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setError('An account with this email already exists. Sign in via the Assessor login page.');
        return;
      }

      setSubmittedPending(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assessor registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedPending) {
    return (
      <AuthShell
        portalLabel="Assessor portal"
        title="Registration submitted — awaiting approval"
        subtitle="Your assessor account is currently set to pending verification."
      >
        <div className="space-y-4">
          <div className="p-4 rounded-[10px] bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] flex items-start gap-3 text-[13px]">
            <Clock className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.5} />
            <p>
              An administrator must verify your Registration ID (<span className="font-mono">{regId}</span>) and approve your account before you can access assigned candidates or record assessments.
            </p>
          </div>
          <Link
            to="/login/assessor"
            className="w-full h-10 rounded-[8px] bg-[#111827] hover:bg-[#1F2937] text-white text-[14px] font-medium inline-flex items-center justify-center"
          >
            Go to assessor sign in
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      portalLabel="Assessor portal"
      title="Assessor registration"
      subtitle="Requires your Assessor Registration ID and sector details. Admin approval is required before access is granted."
    >
      {error && (
        <div className="mb-4 p-3 rounded-[8px] bg-[#FEF2F2] border border-[#FECACA] text-[13px] text-[#B91C1C] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="as-name" className="block text-[13px] font-medium text-[#111827] mb-1">
            Full name
          </label>
          <input
            id="as-name"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Suresh Menon"
            className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
          />
        </div>

        <div>
          <label htmlFor="as-email" className="block text-[13px] font-medium text-[#111827] mb-1">
            Work email
          </label>
          <input
            id="as-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="assessor@example.com"
            className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="as-reg" className="block text-[13px] font-medium text-[#111827] mb-1">
              Assessor Registration ID
            </label>
            <input
              id="as-reg"
              type="text"
              required
              value={regId}
              onChange={(e) => setRegId(e.target.value)}
              placeholder="e.g. ASR-EL-2026-01"
              className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px] font-mono"
            />
          </div>

          <div>
            <label htmlFor="as-sector" className="block text-[13px] font-medium text-[#111827] mb-1">
              Sector / Trade
            </label>
            <select
              id="as-sector"
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
            >
              {SECTORS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="as-password" className="block text-[13px] font-medium text-[#111827] mb-1">
            Password
          </label>
          <PasswordInput
            id="as-password"
            required
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="8+ chars, uppercase, lowercase, number"
            className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || !isOnline}
          className="w-full h-10 rounded-[8px] bg-[#111827] hover:bg-[#1F2937] disabled:opacity-50 text-white text-[14px] font-medium transition-colors"
        >
          {submitting ? 'Submitting registration...' : 'Submit for admin approval'}
        </button>
      </form>

      <div className="mt-5 text-center text-[13px] text-[#4B5565]">
        Already approved?{' '}
        <Link to="/login/assessor" className="text-[#1E40AF] font-medium hover:underline">
          Assessor sign in
        </Link>
      </div>
    </AuthShell>
  );
}
