import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PublicLayout } from '../layouts/PublicLayout';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type { User } from '../types';

const INDIAN_STATES = [
  'Andhra Pradesh', 'Telangana', 'Tamil Nadu', 'Karnataka', 'Kerala',
  'Maharashtra', 'Gujarat', 'Rajasthan', 'Uttar Pradesh', 'Madhya Pradesh',
  'Bihar', 'West Bengal', 'Odisha', 'Punjab', 'Haryana', 'Delhi', 'Other',
];

export function RegisterPage() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [stateName, setStateName] = useState('Andhra Pradesh');
  const [district, setDistrict] = useState('');
  const [educationLevel, setEducationLevel] = useState('');
  const [preferredSector, setPreferredSector] = useState('Electrical');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { user, loginWithToken } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) navigate('/dashboard', { replace: true });
  }, [user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ access_token: string; user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName,
          email,
          mobile,
          password,
          state: stateName,
          district,
          education_level: educationLevel,
          preferred_sector: preferredSector,
        }),
      });
      await loginWithToken(res.access_token, res.user);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="s2q-container" style={{ padding: '40px 16px' }}>
        <div className="s2q-card" style={{ maxWidth: 600, margin: '0 auto' }}>
          <h1 style={{ fontSize: 24, color: '#183B56', margin: '0 0 6px' }}>Candidate Registration</h1>
          <p style={{ color: '#54646E', fontSize: 14, margin: '0 0 20px' }}>
            Create your Skill2Qualify account to record your experience and discover potential skills.
          </p>

          {error && <div className="s2q-alert s2q-alert-error" role="alert">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="s2q-field">
              <label htmlFor="reg-name" className="s2q-label">Full Name *</label>
              <input id="reg-name" className="s2q-input" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Ravi Kumar" />
            </div>

            <div className="s2q-grid-2">
              <div className="s2q-field">
                <label htmlFor="reg-email" className="s2q-label">Email Address *</label>
                <input id="reg-email" type="email" className="s2q-input" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
              </div>
              <div className="s2q-field">
                <label htmlFor="reg-mobile" className="s2q-label">Mobile Number *</label>
                <input id="reg-mobile" type="tel" className="s2q-input" required minLength={8} value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="e.g. 9876543210" />
              </div>
            </div>

            <div className="s2q-grid-2">
              <div className="s2q-field">
                <label htmlFor="reg-state" className="s2q-label">State *</label>
                <select id="reg-state" className="s2q-select" value={stateName} onChange={(e) => setStateName(e.target.value)}>
                  {INDIAN_STATES.map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
              </div>
              <div className="s2q-field">
                <label htmlFor="reg-district" className="s2q-label">District *</label>
                <input id="reg-district" className="s2q-input" required value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="e.g. Visakhapatnam" />
              </div>
            </div>

            <div className="s2q-grid-2">
              <div className="s2q-field">
                <label htmlFor="reg-edu" className="s2q-label">Highest Education (Optional)</label>
                <input id="reg-edu" className="s2q-input" value={educationLevel} onChange={(e) => setEducationLevel(e.target.value)} placeholder="e.g. 10th Pass / ITI / Diploma" />
              </div>
              <div className="s2q-field">
                <label htmlFor="reg-sector" className="s2q-label">Work Sector / Trade</label>
                <select id="reg-sector" className="s2q-select" value={preferredSector} onChange={(e) => setPreferredSector(e.target.value)}>
                  <option value="Electrical">Electrical</option>
                  <option value="Plumbing">Plumbing</option>
                  <option value="Automotive">Automotive</option>
                  <option value="Welding & Fabrication">Welding &amp; Fabrication</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <div className="s2q-field">
              <label htmlFor="reg-password" className="s2q-label">Password *</label>
              <input id="reg-password" type="password" className="s2q-input" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" />
            </div>

            <button type="submit" disabled={submitting} className="s2q-btn s2q-btn-primary" style={{ width: '100%' }}>
              {submitting ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>

          <p style={{ textAlign: 'center', fontSize: 14, color: '#54646E', marginTop: 20, marginBottom: 0 }}>
            Already registered? <Link to="/login" style={{ fontWeight: 600 }}>Log in here</Link>
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { user, loginWithToken } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) navigate('/dashboard', { replace: true });
  }, [user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ access_token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      await loginWithToken(res.access_token, res.user);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="s2q-container" style={{ padding: '48px 16px' }}>
        <div className="s2q-card" style={{ maxWidth: 460, margin: '0 auto' }}>
          <h1 style={{ fontSize: 24, color: '#183B56', margin: '0 0 6px' }}>Candidate Login</h1>
          <p style={{ color: '#54646E', fontSize: 14, margin: '0 0 20px' }}>
            Sign in with your registered email address and password to access your dashboard.
          </p>

          {error && <div className="s2q-alert s2q-alert-error" role="alert">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="s2q-field">
              <label htmlFor="login-email" className="s2q-label">Email Address</label>
              <input id="login-email" type="email" className="s2q-input" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
            </div>

            <div className="s2q-field">
              <label htmlFor="login-password" className="s2q-label">Password</label>
              <input id="login-password" type="password" className="s2q-input" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" />
            </div>

            <button type="submit" disabled={submitting} className="s2q-btn s2q-btn-primary" style={{ width: '100%' }}>
              {submitting ? 'Signing In...' : 'Sign In'}
            </button>
          </form>

          <p style={{ textAlign: 'center', fontSize: 14, color: '#54646E', marginTop: 20, marginBottom: 0 }}>
            New to Skill2Qualify? <Link to="/register" style={{ fontWeight: 600 }}>Register as a candidate</Link>
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}
