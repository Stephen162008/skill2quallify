import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Briefcase,
  FileText,
  Sparkles,
  Award,
  User,
  HelpCircle,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';

const SIDEBAR_ITEMS = [
  { to: '/dashboard', label: 'My Dashboard', icon: LayoutDashboard, end: true },
  { to: '/dashboard/experience', label: 'My Experience', icon: Briefcase, end: false },
  { to: '/dashboard/documents', label: 'My Documents', icon: FileText, end: false },
  { to: '/dashboard/skills', label: 'Skills Identified', icon: Sparkles, end: false },
  { to: '/dashboard/qualifications', label: 'Qualification Options', icon: Award, end: false },
  { to: '/dashboard/profile', label: 'My Profile', icon: User, end: false },
  { to: '/contact', label: 'Help & Support', icon: HelpCircle, end: false },
];

export function DashboardLayout({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const renderLinks = (closeOnClick: boolean) => (
    <>
      {SIDEBAR_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => `s2q-side-link ${isActive ? 'active' : ''}`}
            onClick={closeOnClick ? () => setDrawerOpen(false) : undefined}
          >
            <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
      <button
        type="button"
        onClick={handleLogout}
        className="s2q-side-link"
        style={{
          marginTop: 'auto',
          border: 'none',
          background: 'transparent',
          cursor: 'pointer',
          color: '#B42318',
          textAlign: 'left',
        }}
      >
        <LogOut size={18} strokeWidth={1.75} aria-hidden="true" />
        <span>Log Out</span>
      </button>
    </>
  );

  return (
    <div className="s2q-dash-shell">
      <header className="s2q-dash-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            className="s2q-mobile-menu-btn"
            style={{ background: 'rgba(255,255,255,0.12)', borderColor: 'rgba(255,255,255,0.25)', color: '#FFFFFF' }}
            aria-label="Open navigation menu"
            onClick={() => setDrawerOpen(true)}
          >
            <Menu size={20} />
          </button>
          <BrandLogo to="/dashboard" inverted showTagline={false} />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 14, color: '#E2ECF2' }}>
            {user?.full_name || user?.email}
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="s2q-btn s2q-btn-sm"
            style={{
              background: 'rgba(255,255,255,0.12)',
              color: '#FFFFFF',
              borderColor: 'rgba(255,255,255,0.25)',
            }}
          >
            <LogOut size={16} />
            <span>Log Out</span>
          </button>
        </div>
      </header>

      <div className="s2q-dash-body">
        <aside className="s2q-sidebar" aria-label="Candidate workspace navigation">
          {renderLinks(false)}
        </aside>

        {drawerOpen && (
          <div
            className="s2q-sidebar-mobile-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation drawer"
            onClick={() => setDrawerOpen(false)}
          >
            <div className="s2q-sidebar-mobile-drawer" onClick={(e) => e.stopPropagation()}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 12,
                  padding: '0 8px',
                }}
              >
                <strong style={{ color: '#183B56' }}>Navigation</strong>
                <button
                  type="button"
                  className="s2q-mobile-menu-btn"
                  aria-label="Close navigation menu"
                  onClick={() => setDrawerOpen(false)}
                >
                  <X size={20} />
                </button>
              </div>
              {renderLinks(true)}
            </div>
          </div>
        )}

        <main className="s2q-dash-main">
          <div style={{ maxWidth: 1120, margin: '0 auto' }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: 16,
                marginBottom: 24,
              }}
            >
              <div>
                <h1 style={{ margin: 0, fontSize: 26, color: '#183B56', lineHeight: 1.25 }}>
                  {title}
                </h1>
                {subtitle && (
                  <p style={{ margin: '6px 0 0', color: '#54646E', fontSize: 15, maxWidth: 680 }}>
                    {subtitle}
                  </p>
                )}
              </div>
              {actions && <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>{actions}</div>}
            </div>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
