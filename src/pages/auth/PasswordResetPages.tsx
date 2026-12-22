import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { AuthShell, validateStrongPassword } from '../../components/AuthShell';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { isOnline } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isSupabaseConfigured) {
      setError('Supabase environment variables are not configured.');
      return;
    }
    if (!isOnline) {
      setError('Password reset requires an internet connection.');
      return;
    }

    setSubmitting(true);
    try {
      await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
    } catch {
      // Always show neutral confirmation regardless of whether email exists
    } finally {
      setSubmitting(false);
      setSubmitted(true);
    }
  };

  return (
    <AuthShell
      portalLabel="Password reset"
      title="Reset your password"
      subtitle="Enter your email address to receive a time-limited, single-use password reset link."
    >
      {error && (
        <div className="mb-4 p-3 rounded-[8px] bg-[#FEF2F2] border border-[#FECACA] text-[13px] text-[#B91C1C] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
          <span>{error}</span>
        </div>
      )}

      {submitted ? (
        <div className="space-y-4">
          <div className="p-4 rounded-[10px] bg-[#F0FDF4] border border-[#BBF7D0] text-[13px] text-[#15803D] flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.5} />
            <p>
              If an account exists for <strong>{email}</strong>, a time-limited password reset link has been sent to that email address.
            </p>
          </div>
          <Link
            to="/login"
            className="w-full h-10 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#ECEFF4] text-[#111827] text-[14px] font-medium inline-flex items-center justify-center"
          >
            Return to portal selection
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="fp-email" className="block text-[13px] font-medium text-[#111827] mb-1">
              Email address
            </label>
            <input
              id="fp-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !isOnline}
            className="w-full h-10 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] disabled:opacity-50 text-white text-[14px] font-medium transition-colors"
          >
            {submitting ? 'Sending reset link...' : 'Send reset link'}
          </button>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [hasRecoverySession, setHasRecoverySession] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (active) setHasRecoverySession(Boolean(data.session));
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY' || session) {
        setHasRecoverySession(true);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const pwErr = validateStrongPassword(password);
    if (pwErr) {
      setError(pwErr);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const { data: userRes } = await supabase.auth.getUser();
      let targetLogin = '/login/candidate';
      if (userRes.user) {
        const { data: prof } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', userRes.user.id)
          .maybeSingle();
        if (prof?.role === 'admin') targetLogin = '/login/admin';
        else if (prof?.role === 'assessor') targetLogin = '/login/assessor';
      }

      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) throw updateErr;

      // Invalidate old sessions across devices
      await supabase.auth.signOut({ scope: 'global' });

      setSuccessMsg('Password updated and previous sessions signed out. Redirecting to sign in...');
      setTimeout(() => {
        navigate(targetLogin, { replace: true });
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      portalLabel="Password reset"
      title="Set a new password"
      subtitle="Use at least 8 characters with uppercase, lowercase, and a number."
    >
      {error && (
        <div className="mb-4 p-3 rounded-[8px] bg-[#FEF2F2] border border-[#FECACA] text-[13px] text-[#B91C1C] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
          <span>{error}</span>
        </div>
      )}

      {successMsg ? (
        <div className="p-4 rounded-[10px] bg-[#F0FDF4] border border-[#BBF7D0] text-[13px] text-[#15803D] flex items-start gap-2">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={1.5} />
          <span>{successMsg}</span>
        </div>
      ) : hasRecoverySession === false ? (
        <div className="space-y-4">
          <div className="p-3.5 rounded-[8px] bg-[#FFFBEB] border border-[#FDE68A] text-[13px] text-[#92400E]">
            This reset link is invalid or has expired. Request a new password reset link below.
          </div>
          <Link
            to="/forgot-password"
            className="w-full h-10 rounded-[8px] bg-[#1E40AF] text-white text-[14px] font-medium inline-flex items-center justify-center"
          >
            Request new reset link
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="rp-pw" className="block text-[13px] font-medium text-[#111827] mb-1">
              New password
            </label>
            <input
              id="rp-pw"
              type="password"
              required
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="8+ chars, uppercase, lowercase, number"
              className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
            />
          </div>

          <div>
            <label htmlFor="rp-confirm" className="block text-[13px] font-medium text-[#111827] mb-1">
              Confirm new password
            </label>
            <input
              id="rp-confirm"
              type="password"
              required
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your new password"
              className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || hasRecoverySession === null}
            className="w-full h-10 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] disabled:opacity-50 text-white text-[14px] font-medium transition-colors"
          >
            {submitting ? 'Updating password...' : 'Update password'}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
