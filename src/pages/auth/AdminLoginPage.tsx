import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ShieldAlert, WifiOff } from 'lucide-react';
import { AuthShell } from '../../components/AuthShell';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

const THROTTLE_STORAGE_KEY = 'skillbridge_admin_login_throttle';

interface ThrottleState {
  attempts: number;
  lockedUntil: number;
}

function readThrottle(): ThrottleState {
  try {
    const raw = sessionStorage.getItem(THROTTLE_STORAGE_KEY);
    if (!raw) return { attempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<ThrottleState>;
    return {
      attempts: Number(parsed.attempts || 0),
      lockedUntil: Number(parsed.lockedUntil || 0),
    };
  } catch {
    return { attempts: 0, lockedUntil: 0 };
  }
}

function saveThrottle(state: ThrottleState) {
  sessionStorage.setItem(THROTTLE_STORAGE_KEY, JSON.stringify(state));
}

export function AdminLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockSeconds, setLockSeconds] = useState(0);

  const { profile, isOnline, refreshProfile, signOut } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (profile?.role === 'admin') {
      navigate('/admin', { replace: true });
    }
  }, [profile, navigate]);

  useEffect(() => {
    const updateCountdown = () => {
      const { lockedUntil } = readThrottle();
      const remaining = Math.max(0, Math.ceil((lockedUntil - Date.now()) / 1000));
      setLockSeconds(remaining);
    };
    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, []);

  const recordFailedAttempt = () => {
    const current = readThrottle();
    const attempts = current.attempts + 1;
    let lockMs = 0;
    if (attempts >= 5) lockMs = 120_000;
    else if (attempts >= 3) lockMs = 30_000;
    const lockedUntil = lockMs > 0 ? Date.now() + lockMs : 0;
    saveThrottle({ attempts, lockedUntil });
    if (lockMs > 0) {
      setLockSeconds(Math.ceil(lockMs / 1000));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (lockSeconds > 0) {
      setError(`Too many failed attempts. Try again in ${lockSeconds} seconds.`);
      return;
    }
    if (!isSupabaseConfigured) {
      setError('Supabase environment variables are not configured.');
      return;
    }
    if (!isOnline) {
      setError('Administrator login requires an internet connection.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInErr || !data.user) {
        recordFailedAttempt();
        throw new Error('Invalid administrator credentials.');
      }

      const loaded = await refreshProfile(data.user.id);
      if (!loaded || loaded.role !== 'admin') {
        await signOut();
        recordFailedAttempt();
        throw new Error('Access denied. This portal is restricted to administrators only.');
      }

      saveThrottle({ attempts: 0, lockedUntil: 0 });
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Administrator sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      portalLabel="Admin portal"
      title="Administrator sign in"
      subtitle="Restricted access. Administrator accounts cannot be created via public registration."
    >
      {!isOnline && (
        <div className="mb-4 p-3 rounded-[8px] bg-[#FFFBEB] border border-[#FDE68A] text-[13px] text-[#92400E] flex items-start gap-2">
          <WifiOff className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
          <span>You are offline. Administrator login requires an internet connection.</span>
        </div>
      )}

      {lockSeconds > 0 && (
        <div className="mb-4 p-3 rounded-[8px] bg-[#FFFBEB] border border-[#FDE68A] text-[13px] text-[#92400E] flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
          <span className="tabular-nums">
            Login temporarily throttled for security. Please wait {lockSeconds}s before retrying.
          </span>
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
          <label htmlFor="adm-email" className="block text-[13px] font-medium text-[#111827] mb-1">
            Administrator email
          </label>
          <input
            id="adm-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@example.com"
            className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="adm-password" className="block text-[13px] font-medium text-[#111827]">
              Password
            </label>
            <Link to="/forgot-password" className="text-[12px] text-[#1E40AF] hover:underline">
              Forgot password?
            </Link>
          </div>
          <input
            id="adm-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter administrator password"
            className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || !isOnline || lockSeconds > 0}
          className="w-full h-10 rounded-[8px] bg-[#111827] hover:bg-[#1F2937] disabled:opacity-50 text-white text-[14px] font-medium transition-colors"
        >
          {submitting
            ? 'Verifying...'
            : lockSeconds > 0
            ? `Locked (${lockSeconds}s)`
            : 'Sign in as administrator'}
        </button>
      </form>
    </AuthShell>
  );
}
