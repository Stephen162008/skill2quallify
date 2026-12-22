import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, WifiOff, ArrowLeft } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const [searchParams] = useSearchParams();
  const initialMode = searchParams.get('mode') === 'register' ? 'register' : 'login';
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const { profile, isOnline, refreshProfile } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (profile) {
      if (profile.role === 'admin') navigate('/admin', { replace: true });
      else if (profile.role === 'assessor') navigate('/assessor', { replace: true });
      else navigate('/candidate', { replace: true });
    }
  }, [profile, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!isSupabaseConfigured) {
      setError('Supabase environment variables are not configured. Check .env.local or deployment settings.');
      return;
    }

    if (!isOnline) {
      setError('First-time login or registration requires an internet connection.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        if (fullName.trim().length < 2) {
          throw new Error('Please enter your full name.');
        }
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }

        // Public registration ALWAYS creates a candidate account (enforced server-side by Postgres trigger).
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
          },
        });

        if (signUpError) throw signUpError;

        // Supabase returns an empty identities array when the email is already registered
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          setInfoMessage(
            'An account with this email already exists and is ready to use. Click Sign in below with your password.'
          );
          setMode('login');
          return;
        }

        if (data.session?.user) {
          await refreshProfile(data.session.user.id);
          navigate('/candidate', { replace: true });
        } else {
          setInfoMessage(
            'Candidate account created. Please check your email to confirm your address before signing in, or sign in directly if email confirmation is disabled.'
          );
          setMode('login');
        }
      } else {
        const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (signInError) throw signInError;
        if (!data.user) throw new Error('Sign in succeeded but no user profile was returned.');

        const loadedProfile = await refreshProfile(data.user.id);
        if (!loadedProfile) {
          throw new Error('Could not load your user profile. Please try signing in again.');
        }

        if (loadedProfile.role === 'admin') navigate('/admin', { replace: true });
        else if (loadedProfile.role === 'assessor') navigate('/assessor', { replace: true });
        else navigate('/candidate', { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex flex-col justify-between">
      <header className="h-14 border-b border-[#111827]/10 bg-white">
        <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 text-[#111827] hover:text-[#1E40AF] transition-colors">
            <ArrowLeft className="w-4 h-4 text-[#6B7487]" strokeWidth={1.5} />
            <span className="text-[14px]">Back to SkillBridge</span>
          </Link>
          <span className="text-[13px] font-mono text-[#6B7487]">Single sign-in · 3 roles</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-[440px]">
          <div className="bg-white rounded-[16px] border border-[#111827]/10 shadow-[0_2px_8px_rgba(0,0,0,0.04)] p-6 sm:p-8">
            <div className="flex items-center gap-2.5 mb-5">
              <span className="w-7 h-7 rounded-[6px] bg-[#1E40AF] text-white flex items-center justify-center font-mono text-xs font-medium">
                SB
              </span>
              <span className="text-[16px] font-semibold text-[#111827]">SkillBridge</span>
            </div>

            {/* Mode tabs */}
            <div className="grid grid-cols-2 p-1 rounded-[10px] bg-[#ECEFF4] mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`h-9 rounded-[8px] text-[14px] font-medium transition-colors ${
                  mode === 'login'
                    ? 'bg-white text-[#111827] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                    : 'text-[#4B5565] hover:text-[#111827]'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`h-9 rounded-[8px] text-[14px] font-medium transition-colors ${
                  mode === 'register'
                    ? 'bg-white text-[#111827] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                    : 'text-[#4B5565] hover:text-[#111827]'
                }`}
              >
                Candidate register
              </button>
            </div>

            <h1 className="text-[20px] font-medium text-[#111827]">
              {mode === 'login' ? 'Sign in to your account' : 'Create a candidate account'}
            </h1>
            <p className="text-[13px] text-[#4B5565] mt-1">
              {mode === 'login'
                ? 'Candidates, approved assessors, and admins sign in here. Your workspace loads automatically from your server-assigned role.'
                : 'Public registration creates a candidate account only. Assessor and admin privileges are granted exclusively through administrative approval.'}
            </p>

            {!isOnline && (
              <div className="mt-4 p-3 rounded-[8px] bg-[#FFFBEB] border border-[#FDE68A] text-[13px] text-[#92400E] flex items-start gap-2">
                <WifiOff className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                <span>
                  You are offline. First-time login requires an internet connection. Previously authenticated assessors can reopen their cached workspace once signed in online.
                </span>
              </div>
            )}

            {error && (
              <div className="mt-4 p-3 rounded-[8px] bg-[#FEF2F2] border border-[#FECACA] text-[13px] text-[#B91C1C] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                <span>{error}</span>
              </div>
            )}

            {infoMessage && (
              <div className="mt-4 p-3 rounded-[8px] bg-[#F0FDF4] border border-[#BBF7D0] text-[13px] text-[#15803D]">
                {infoMessage}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === 'register' && (
                <div>
                  <label htmlFor="fullName" className="block text-[13px] font-medium text-[#111827] mb-1">
                    Full name
                  </label>
                  <input
                    id="fullName"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ravi Kumar"
                    className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px] text-[#111827] placeholder:text-[#6B7487]"
                  />
                </div>
              )}

              <div>
                <label htmlFor="email" className="block text-[13px] font-medium text-[#111827] mb-1">
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px] text-[#111827] placeholder:text-[#6B7487]"
                />
              </div>

              <div>
                <label htmlFor="password" className="block text-[13px] font-medium text-[#111827] mb-1">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px] text-[#111827] placeholder:text-[#6B7487]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !isOnline}
                className="w-full h-10 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] disabled:opacity-50 text-white text-[14px] font-medium transition-colors"
              >
                {submitting
                  ? mode === 'register'
                    ? 'Creating account...'
                    : 'Signing in...'
                  : mode === 'register'
                  ? 'Create candidate account'
                  : 'Sign in'}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
