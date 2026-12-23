import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, WifiOff, Mail, Phone } from 'lucide-react';
import { AuthShell, PasswordInput, validateStrongPassword } from '../../components/AuthShell';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

const TRADES = [
  'Electrician',
  'Tailor',
  'Plumber',
  'Automotive',
  'Carpenter',
  'Welder',
  'AC & Refrigeration Technician',
  'Solar PV Installer',
  'Other',
];

function normalizePhoneE164(raw: string): string {
  const cleaned = raw.replace(/[\s\-()]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) return cleaned;
  if (/^\d{10}$/.test(cleaned)) return `+91${cleaned}`;
  if (/^91\d{10}$/.test(cleaned)) return `+${cleaned}`;
  return `+${cleaned}`;
}

export function CandidateLoginPage() {
  const [authMode, setAuthMode] = useState<'email' | 'phone'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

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

  const finalizeCandidateSession = async (userId: string) => {
    const loaded = await refreshProfile(userId);
    if (!loaded) {
      throw new Error('Could not load your user profile. Please try again.');
    }
    if (loaded.role !== 'candidate') {
      await signOut();
      if (loaded.role === 'admin') {
        throw new Error('Invalid login credentials.');
      }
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
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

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
      await finalizeCandidateSession(data.user.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    if (!isSupabaseConfigured) {
      setError('Supabase environment variables are not configured.');
      return;
    }
    if (!isOnline) {
      setError('Phone OTP sign-in requires an internet connection.');
      return;
    }
    const formatted = normalizePhoneE164(phoneInput);
    if (!/^\+\d{10,15}$/.test(formatted)) {
      setError('Enter a valid 10-digit mobile number or full international number (e.g. +919876543210).');
      return;
    }

    setSubmitting(true);
    try {
      const { error: otpErr } = await supabase.auth.signInWithOtp({
        phone: formatted,
      });
      if (otpErr) throw otpErr;
      setOtpSent(true);
      setInfoMessage(`6-digit OTP sent via SMS to ${formatted}. Enter it below within 60 seconds.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send SMS OTP.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const formatted = normalizePhoneE164(phoneInput);
    if (otpCode.trim().length < 6) {
      setError('Enter the 6-digit SMS verification code.');
      return;
    }
    setSubmitting(true);
    try {
      localStorage.setItem('skillbridge_remember_me', rememberMe ? '1' : '0');
      const { data, error: verifyErr } = await supabase.auth.verifyOtp({
        phone: formatted,
        token: otpCode.trim(),
        type: 'sms',
      });
      if (verifyErr) throw verifyErr;
      if (!data.user) throw new Error('Verification succeeded but no user was returned.');
      await finalizeCandidateSession(data.user.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired OTP code.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      portalLabel="Candidate portal"
      title="Candidate sign in"
      subtitle="Sign in with your email or phone number (SMS OTP) to manage your experience and assessment progress."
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

      {infoMessage && (
        <div className="mb-4 p-3 rounded-[8px] bg-[#F0FDF4] border border-[#BBF7D0] text-[13px] text-[#15803D]">
          {infoMessage}
        </div>
      )}

      {/* Email / Phone switcher */}
      <div className="grid grid-cols-2 gap-1.5 p-1 mb-4 rounded-[8px] bg-[#F4F6F9] border border-[#111827]/10">
        <button
          type="button"
          onClick={() => {
            setAuthMode('email');
            setError(null);
            setInfoMessage(null);
          }}
          className={`h-9 rounded-[6px] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
            authMode === 'email'
              ? 'bg-white text-[#111827] shadow-xs border border-[#111827]/10'
              : 'text-[#4B5565] hover:text-[#111827]'
          }`}
        >
          <Mail className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span>Email</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setAuthMode('phone');
            setError(null);
            setInfoMessage(null);
          }}
          className={`h-9 rounded-[6px] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
            authMode === 'phone'
              ? 'bg-white text-[#111827] shadow-xs border border-[#111827]/10'
              : 'text-[#4B5565] hover:text-[#111827]'
          }`}
        >
          <Phone className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span>Phone OTP</span>
        </button>
      </div>

      {authMode === 'email' ? (
        <form onSubmit={handleEmailSubmit} className="space-y-4">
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
              <Link to="/forgot-password" className="text-[12px] text-[#1E40AF] hover:underline">
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              id="cand-password"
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
            {submitting ? 'Signing in...' : 'Sign in as candidate'}
          </button>
        </form>
      ) : !otpSent ? (
        <form onSubmit={handleSendPhoneOtp} className="space-y-4">
          <div>
            <label htmlFor="cand-phone" className="block text-[13px] font-medium text-[#111827] mb-1">
              Mobile number
            </label>
            <input
              id="cand-phone"
              type="tel"
              required
              autoComplete="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="+91 9876543210 or 9876543210"
              className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
            />
            <p className="text-[11px] text-[#6B7487] mt-1">
              10-digit numbers automatically use +91 (India). Include country code for other regions.
            </p>
          </div>

          <button
            type="submit"
            disabled={submitting || googleLoading || !isOnline}
            className="w-full h-10 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] disabled:opacity-50 text-white text-[14px] font-medium transition-colors"
          >
            {submitting ? 'Sending OTP...' : 'Send 6-digit SMS OTP'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyPhoneOtp} className="space-y-4">
          <div>
            <label htmlFor="cand-otp" className="block text-[13px] font-medium text-[#111827] mb-1">
              Enter 6-digit SMS code
            </label>
            <input
              id="cand-otp"
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
              placeholder="123456"
              className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[16px] font-mono tracking-widest text-center"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !isOnline}
            className="w-full h-10 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] disabled:opacity-50 text-white text-[14px] font-medium transition-colors"
          >
            {submitting ? 'Verifying...' : 'Verify & sign in'}
          </button>

          <button
            type="button"
            onClick={() => {
              setOtpSent(false);
              setOtpCode('');
              setInfoMessage(null);
            }}
            className="w-full text-[12px] text-[#4B5565] hover:text-[#111827]"
          >
            Change phone number or resend OTP
          </button>
        </form>
      )}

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
        New candidate?{' '}
        <Link to="/signup/candidate" className="text-[#1E40AF] font-medium hover:underline">
          Create a candidate account
        </Link>
      </div>
    </AuthShell>
  );
}

export function CandidateSignupPage() {
  const [signupMode, setSignupMode] = useState<'email' | 'phone'>('email');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [trade, setTrade] = useState('Electrician');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [awaitingPhoneOtp, setAwaitingPhoneOtp] = useState(false);
  const [pendingPhone, setPendingPhone] = useState('');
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
      if (signupMode === 'phone') {
        const formattedPhone = normalizePhoneE164(phone);
        if (!/^\+\d{10,15}$/.test(formattedPhone)) {
          throw new Error('Enter a valid 10-digit mobile number or full international number (e.g. +919876543210).');
        }
        const { data, error: signUpErr } = await supabase.auth.signUp({
          phone: formattedPhone,
          password,
          options: {
            data: {
              full_name: fullName.trim(),
              phone: formattedPhone,
              trade,
              requested_role: 'candidate',
            },
          },
        });
        if (signUpErr) throw signUpErr;

        if (data.session?.user) {
          await refreshProfile(data.session.user.id);
          navigate('/candidate', { replace: true });
        } else {
          setPendingPhone(formattedPhone);
          setAwaitingPhoneOtp(true);
          setInfoMessage(`6-digit confirmation OTP sent via SMS to ${formattedPhone}. Enter it below to activate your account.`);
        }
        return;
      }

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
        setInfoMessage('An account with this email already exists. Sign in using the candidate login page.');
        return;
      }

      if (data.session?.user) {
        await refreshProfile(data.session.user.id);
        navigate('/candidate', { replace: true });
      } else {
        setInfoMessage(
          'Candidate account created. Please verify your email address from the link sent to your inbox, then sign in.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPhoneSignupOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (otpCode.trim().length < 6) {
      setError('Enter the 6-digit SMS code sent to your mobile number.');
      return;
    }
    setSubmitting(true);
    try {
      const { data, error: verifyErr } = await supabase.auth.verifyOtp({
        phone: pendingPhone,
        token: otpCode.trim(),
        type: 'sms',
      });
      if (verifyErr) throw verifyErr;
      if (data.user) {
        await refreshProfile(data.user.id);
        navigate('/candidate', { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired OTP code.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      portalLabel="Candidate portal"
      title="Create a candidate account"
      subtitle="Register with your email or phone number (SMS OTP) to record your experience and start assessment."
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

      {awaitingPhoneOtp ? (
        <form onSubmit={handleConfirmPhoneSignupOtp} className="space-y-4">
          <div>
            <label htmlFor="cs-otp" className="block text-[13px] font-medium text-[#111827] mb-1">
              6-digit SMS verification code
            </label>
            <input
              id="cs-otp"
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
              placeholder="123456"
              className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[16px] font-mono tracking-widest text-center"
            />
          </div>
          <button
            type="submit"
            disabled={submitting || !isOnline}
            className="w-full h-10 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] disabled:opacity-50 text-white text-[14px] font-medium transition-colors"
          >
            {submitting ? 'Verifying...' : 'Confirm phone & continue'}
          </button>
          <button
            type="button"
            onClick={() => {
              setAwaitingPhoneOtp(false);
              setOtpCode('');
            }}
            className="w-full text-[12px] text-[#4B5565] hover:text-[#111827]"
          >
            Back to registration form
          </button>
        </form>
      ) : (
        <>
          {/* Email / Phone switcher */}
          <div className="grid grid-cols-2 gap-1.5 p-1 mb-4 rounded-[8px] bg-[#F4F6F9] border border-[#111827]/10">
            <button
              type="button"
              onClick={() => {
                setSignupMode('email');
                setError(null);
              }}
              className={`h-9 rounded-[6px] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                signupMode === 'email'
                  ? 'bg-white text-[#111827] shadow-xs border border-[#111827]/10'
                  : 'text-[#4B5565] hover:text-[#111827]'
              }`}
            >
              <Mail className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Sign up with Email</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSignupMode('phone');
                setError(null);
              }}
              className={`h-9 rounded-[6px] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                signupMode === 'phone'
                  ? 'bg-white text-[#111827] shadow-xs border border-[#111827]/10'
                  : 'text-[#4B5565] hover:text-[#111827]'
              }`}
            >
              <Phone className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Sign up with Phone</span>
            </button>
          </div>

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

            {signupMode === 'email' ? (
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
                  <label htmlFor="cs-phone-opt" className="block text-[13px] font-medium text-[#111827] mb-1">
                    Phone (optional)
                  </label>
                  <input
                    id="cs-phone-opt"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="98XXXXXX10"
                    className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label htmlFor="cs-phone-req" className="block text-[13px] font-medium text-[#111827] mb-1">
                  Mobile number (SMS OTP)
                </label>
                <input
                  id="cs-phone-req"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 9876543210 or 9876543210"
                  className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[14px]"
                />
                <p className="text-[11px] text-[#6B7487] mt-1">
                  10-digit numbers automatically use +91 (India). You will receive a 6-digit SMS code to confirm.
                </p>
              </div>
            )}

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
              <PasswordInput
                id="cs-password"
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
              {submitting ? 'Creating account...' : signupMode === 'phone' ? 'Register & send SMS OTP' : 'Create candidate account'}
            </button>
          </form>
        </>
      )}

      <div className="mt-5 text-center text-[13px] text-[#4B5565]">
        Already registered?{' '}
        <Link to="/login/candidate" className="text-[#1E40AF] font-medium hover:underline">
          Candidate sign in
        </Link>
      </div>
    </AuthShell>
  );
}
