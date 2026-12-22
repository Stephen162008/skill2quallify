import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, WifiOff } from 'lucide-react';
import { AuthShell, validateStrongPassword } from '../../components/AuthShell';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

const TRADES = [
  'Electrician',
  'Plumber',
  'Carpenter',
  'Welder',
  'AC & Refrigeration Technician',
  'Solar PV Installer',
  'Other',
];

export function CandidateLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { profile, isOnline, refreshProfile, signOut } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (profile?.role === 'candidate') {
      navigate('/candidate', { replace: true });
    }
  }, [profile, navigate]);

  const handleGoogleSignIn = async () => {
    setError(null);
    if (!isSupabaseConfigured) {
      setError('Supabase environment variables are not configured.');
      return;
    }
    if (!isOnline) {
      setError('Signing in with Google requires an internet connection.');
      return;
    }
    setGoogleLoading(true);
    try {
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/login/candidate` },
      });
      if (oauthErr) throw oauthErr;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isSupabaseConfigured) {
      setError('Supabase environment variables are not configured.');
      return;
    }
    if (!isOnline) {
      setError('First-time login requires an internet connection.');
      return;
    }

    setSubmitting(true);
    try {
      localStorage.setItem('skillbridge_remember_me', rememberMe ? '1' : '0');
      const { data, error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInErr) throw signInErr;
      if (!data.user) throw new Error('Sign in succeeded but no user profile was returned.');

      const loaded = await refreshProfile(data.user.id);
      if (!loaded) {
        throw new Error('Could not load your user profile. Please try again.');
      }
      if (loaded.role !== 'candidate') {
        await signOut();
        throw new Error(
          `This account is registered as "${loaded.role}". Please sign in using the ${loaded.role} portal.`
        );
      }

      if (!rememberMe) {
        sessionStorage.setItem('skillbridge_session_only', '1');
      } else {
        sessionStorage.removeItem('skillbridge_session_only');
      }

      navigate('/candidate', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      portalLabel="Worker portal"
      title="Candidate / Worker sign in"
      subtitle="Sign in to manage your work experience and view your assessment progress."
    >
      {!isOnline && (
        <div className="mb-4 p-3 rounded-[8px] bg-[#FFFBEB] border border-[#FDE68A] text-[13px] text-[#92400E] flex items-start gap-2">
          <WifiOff className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
          <span>You are offline. Signing in requires an internet connection.</span>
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
          <label htmlFor="cand-email" className="block text-[13px] font-medium text-[#111827] mb-1">
            Email address
          </label>
          <input
            id="cand-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="cand-password" className="block text-[13px] font-medium text-[#111827]">
              Password
            </label>
            <Link
              to="/forgot-password"
              className="text-[12px] text-[#1E40AF] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <input
            id="cand-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
          />
        </div>

        <label className="flex items-center gap-2 text-[13px] text-[#4B5565]">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="rounded border-[#111827]/25"
          />
          <span>Remember me on this device</span>
        </label>

        <button
          type="submit"
          disabled={submitting || googleLoading || !isOnline}
          className="w-full h-10 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] disabled:opacity-50 text-white text-[14px] font-medium transition-colors"
        >
          {submitting ? 'Signing in...' : 'Sign in as worker'}
        </button>
      </form>

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-[#111827]/10" />
        <span className="text-[12px] text-[#6B7487]">or</span>
        <div className="h-px flex-1 bg-[#111827]/10" />
      </div>

      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={submitting || googleLoading || !isOnline}
        className="w-full h-10 px-4 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#ECEFF4] disabled:opacity-50 text-[#111827] text-[14px] font-medium inline-flex items-center justify-center gap-2.5 transition-colors"
      >
        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.65z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.88-3c-1.07.72-2.45 1.15-4.05 1.15-3.12 0-5.76-2.1-6.7-4.94H1.3v3.1A12 12 0 0 0 12 24z"
          />
          <path
            fill="#FBBC05"
            d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.76 0 3.34.6 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.3 6.6l4 3.1c.94-2.84 3.58-4.95 6.7-4.95z"
          />
        </svg>
        <span>{googleLoading ? 'Redirecting to Google...' : 'Continue with Google'}</span>
      </button>

      <div className="mt-5 text-center text-[13px] text-[#4B5565]">
        New worker?{' '}
        <Link to="/signup/candidate" className="text-[#1E40AF] font-medium hover:underline">
          Create a worker account
        </Link>
      </div>
    </AuthShell>
  );
}

export function CandidateSignupPage() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [trade, setTrade] = useState('Electrician');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const { isOnline, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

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
            phone: phone.trim(),
            trade,
            requested_role: 'candidate',
          },
        },
      });
      if (signUpErr) throw signUpErr;

      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setInfoMessage('An account with this email already exists. Sign in using the worker login page.');
        return;
      }

      if (data.session?.user) {
        await refreshProfile(data.session.user.id);
        navigate('/candidate', { replace: true });
      } else {
        setInfoMessage(
          'Worker account created. Please verify your email address from the link sent to your inbox, then sign in.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      portalLabel="Worker portal"
      title="Create a worker account"
      subtitle="Register to record your hands-on experience and start your skill assessment."
    >
      {error && (
        <div className="mb-4 p-3 rounded-[8px] bg-[#FEF2F2] border border-[#FECACA] text-[13px] text-[#B91C1C] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
          <span>{error}</span>
        </div>
      )}

      {infoMessage && (
        <div className="mb-4 p-3 rounded-[8px] bg-[#F0FDF4] border border-[#BBF7D0] text-[13px] text-[#15803D]">
          {infoMessage}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="cs-name" className="block text-[13px] font-medium text-[#111827] mb-1">
            Full name
          </label>
          <input
            id="cs-name"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Ravi Kumar"
            className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="cs-email" className="block text-[13px] font-medium text-[#111827] mb-1">
              Email address
            </label>
            <input
              id="cs-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
            />
          </div>
          <div>
            <label htmlFor="cs-phone" className="block text-[13px] font-medium text-[#111827] mb-1">
              Phone (optional)
            </label>
            <input
              id="cs-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="98XXXXXX10"
              className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="cs-trade" className="block text-[13px] font-medium text-[#111827] mb-1">
            Trade / Sector preference
          </label>
          <select
            id="cs-trade"
            value={trade}
            onChange={(e) => setTrade(e.target.value)}
            className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
          >
            {TRADES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="cs-password" className="block text-[13px] font-medium text-[#111827] mb-1">
            Password
          </label>
          <input
            id="cs-password"
            type="password"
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
          className="w-full h-10 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] disabled:opacity-50 text-white text-[14px] font-medium transition-colors"
        >
          {submitting ? 'Creating account...' : 'Create worker account'}
        </button>
      </form>

      <div className="mt-5 text-center text-[13px] text-[#4B5565]">
        Already registered?{' '}
        <Link to="/login/candidate" className="text-[#1E40AF] font-medium hover:underline">
          Worker sign in
        </Link>
      </div>
    </AuthShell>
  );
}
