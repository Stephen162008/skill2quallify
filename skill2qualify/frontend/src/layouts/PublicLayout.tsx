import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <div className="s2q-infobar">
        <div className="s2q-container s2q-infobar-inner">
          <span>Skill2Qualify — Candidate Skill Identification &amp; Qualification Pathway Portal</span>
          <span>Notice: Does not independently issue official certificates</span>
        </div>
      </div>

      <header className="s2q-header">
        <div className="s2q-container s2q-header-inner">
          <BrandLogo />

          <nav className="s2q-nav" aria-label="Primary navigation">
            <NavLink to="/about" className="s2q-nav-link">
              About
            </NavLink>
            <NavLink to="/how-it-works" className="s2q-nav-link">
              How It Works
            </NavLink>
            <NavLink to="/faqs" className="s2q-nav-link">
              FAQs
            </NavLink>
            <NavLink to="/contact" className="s2q-nav-link">
              Contact &amp; Help
            </NavLink>
            {user ? (
              <Link to="/dashboard" className="s2q-btn s2q-btn-primary s2q-btn-sm">
                My Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="s2q-btn s2q-btn-secondary s2q-btn-sm">
                  Login
                </Link>
                <Link to="/register" className="s2q-btn s2q-btn-primary s2q-btn-sm">
                  Get Started
                </Link>
              </>
            )}
          </nav>

          <button
            type="button"
            className="s2q-mobile-menu-btn"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>

        {menuOpen && (
          <nav className="s2q-mobile-nav-panel" aria-label="Mobile navigation">
            <Link to="/about" className="s2q-side-link" onClick={() => setMenuOpen(false)}>
              About Skill2Qualify
            </Link>
            <Link to="/how-it-works" className="s2q-side-link" onClick={() => setMenuOpen(false)}>
              How It Works
            </Link>
            <Link to="/faqs" className="s2q-side-link" onClick={() => setMenuOpen(false)}>
              FAQs
            </Link>
            <Link to="/contact" className="s2q-side-link" onClick={() => setMenuOpen(false)}>
              Contact &amp; Help
            </Link>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              {user ? (
                <Link
                  to="/dashboard"
                  className="s2q-btn s2q-btn-primary"
                  style={{ flex: 1 }}
                  onClick={() => setMenuOpen(false)}
                >
                  My Dashboard
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="s2q-btn s2q-btn-secondary"
                    style={{ flex: 1 }}
                    onClick={() => setMenuOpen(false)}
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    className="s2q-btn s2q-btn-primary"
                    style={{ flex: 1 }}
                    onClick={() => setMenuOpen(false)}
                  >
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </nav>
        )}
      </header>

      <main style={{ flex: 1 }}>{children}</main>

      <footer className="s2q-footer">
        <div className="s2q-container">
          <div className="s2q-grid-3" style={{ gap: 24, marginBottom: 24 }}>
            <div>
              <strong style={{ color: '#FFFFFF', fontSize: 16 }}>Skill2Qualify</strong>
              <p style={{ fontSize: 14, marginTop: 8 }}>
                Turning Experience into Recognised Competencies. Built by Team Restart, NSRIT.
              </p>
            </div>
            <div>
              <strong style={{ color: '#FFFFFF', fontSize: 14 }}>Platform</strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8, fontSize: 14 }}>
                <Link to="/about">About Skill2Qualify</Link>
                <Link to="/how-it-works">How It Works</Link>
                <Link to="/faqs">FAQs</Link>
                <Link to="/contact">Contact &amp; Help</Link>
              </div>
            </div>
            <div>
              <strong style={{ color: '#FFFFFF', fontSize: 14 }}>Policies &amp; Notice</strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8, fontSize: 14 }}>
                <Link to="/privacy-policy">Privacy Policy</Link>
                <Link to="/terms">Terms of Use</Link>
              </div>
            </div>
          </div>
          <div
            style={{
              borderTop: '1px solid rgba(255,255,255,0.16)',
              paddingTop: 16,
              fontSize: 13,
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <span>Final competency verification and official certification remain with authorised human assessors and recognised Awarding Bodies.</span>
            <span>Skill2Qualify · Review 2 Prototype</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
