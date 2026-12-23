import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, ArrowRight, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface PublicShellProps {
  children: React.ReactNode;
}

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/about', label: 'About' },
  { to: '/how-it-works', label: 'How It Works' },
  { to: '/qualifications', label: 'Qualifications' },
  { to: '/faqs', label: 'FAQs' },
  { to: '/contact', label: 'Contact & Help' },
];

export function PublicShell({ children }: PublicShellProps) {
  const { profile } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [nowStr, setNowStr] = useState(() =>
    new Date().toLocaleString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  );

  useEffect(() => {
    const id = setInterval(() => {
      setNowStr(
        new Date().toLocaleString('en-IN', {
          weekday: 'long',
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      );
    }, 30000);
    return () => clearInterval(id);
  }, []);

  const dashboardPath =
    profile?.role === 'admin'
      ? '/admin'
      : profile?.role === 'assessor'
      ? '/assessor'
      : '/candidate';

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-[#111827] flex flex-col">
      {/* Institutional utility bar inspired by public civic portals */}
      <div className="bg-[#1C2434] text-[#E2E8F0] text-[12px]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 min-h-[36px] py-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-3.5 h-3.5 text-[#D99B16] shrink-0" strokeWidth={1.5} />
            <span>
              RPL Support Portal · Team Restart, NSRIT · Does not independently issue official certificates
            </span>
          </div>
          <div className="hidden sm:block font-mono text-[11px] text-[#CBD5E1] tabular-nums">
            {nowStr}
          </div>
        </div>
      </div>

      {/* Main navigation header */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#111827]/10">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link
            to="/"
            className="flex items-center gap-3 rounded-[8px] py-1 focus-visible:outline-2 focus-visible:outline-[#1D5FA7] focus-visible:outline-offset-2 shrink-0"
          >
            <img src="/logo.png" alt="Skill2Qualify" className="h-10 w-auto object-contain" />
            <div className="hidden sm:block leading-tight border-l border-[#111827]/10 pl-3">
              <div className="text-[12px] font-medium text-[#0B2545]">RPL Recognition &amp; Assessment</div>
              <div className="text-[11px] text-[#64748B]">Turning Experience into Recognised Competencies</div>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-1" aria-label="Primary navigation">
            {NAV_LINKS.map((item) => {
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`px-3 py-2 rounded-[8px] text-[14px] transition-colors ${
                    active
                      ? 'text-[#0B2545] font-medium bg-[#EEF3F9]'
                      : 'text-[#475569] hover:text-[#111827] hover:bg-[#F4F6F9]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5">
            {profile ? (
              <Link
                to={dashboardPath}
                className="h-10 px-4 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] text-white text-[14px] font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <span>Open workspace</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="h-10 px-4 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] text-white text-[14px] font-medium inline-flex items-center transition-colors"
                >
                  Login
                </Link>
                <Link
                  to="/signup/candidate"
                  className="hidden sm:inline-flex h-10 px-4 rounded-[8px] border border-[#111827]/20 bg-white hover:bg-[#F4F6F9] text-[#111827] text-[14px] font-medium items-center transition-colors"
                >
                  Register
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden h-10 w-10 rounded-[8px] border border-[#111827]/12 bg-white inline-flex items-center justify-center text-[#111827]"
            >
              {mobileOpen ? <X className="w-5 h-5" strokeWidth={1.5} /> : <Menu className="w-5 h-5" strokeWidth={1.5} />}
            </button>
          </div>
        </div>

        {/* Mobile menu drawer */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-[#111827]/10 bg-white px-4 py-3 space-y-1">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2.5 rounded-[8px] text-[14px] text-[#111827] hover:bg-[#F4F6F9]"
              >
                {item.label}
              </Link>
            ))}
            {!profile && (
              <div className="pt-2 border-t border-[#111827]/10 flex gap-2">
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 h-10 rounded-[8px] bg-[#1D5FA7] text-white text-[14px] font-medium inline-flex items-center justify-center"
                >
                  Login
                </Link>
                <Link
                  to="/signup/candidate"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 h-10 rounded-[8px] border border-[#111827]/20 text-[#111827] text-[14px] font-medium inline-flex items-center justify-center"
                >
                  Register
                </Link>
              </div>
            )}
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {/* Institutional footer */}
      <footer className="bg-[#0B2545] text-[#CBD5E1] mt-12">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 md:grid-cols-12 gap-8 text-[13px]">
          <div className="md:col-span-5 space-y-3">
            <div className="inline-flex items-center bg-white rounded-[8px] px-3 py-1.5">
              <img src="/logo.png" alt="Skill2Qualify" className="h-7 w-auto object-contain" />
            </div>
            <p className="text-[#CBD5E1] leading-relaxed max-w-md">
              Skill2Qualify helps candidates document informal work experience, explore relevant qualification standards, and undergo structured human assessment. Built by Team Restart, NSRIT.
            </p>
            <p className="text-[12px] text-[#94A3B8] leading-relaxed">
              Boundary notice: Skill2Qualify is an RPL support platform and does not independently issue official certificates. Final competency verification and certification remain with authorised assessors and recognised Awarding Bodies.
            </p>
          </div>

          <div className="md:col-span-3 space-y-2">
            <div className="text-[14px] font-medium text-white">Platform</div>
            <ul className="space-y-1.5">
              <li><Link to="/about" className="hover:text-white transition-colors">About Skill2Qualify</Link></li>
              <li><Link to="/how-it-works" className="hover:text-white transition-colors">How It Works</Link></li>
              <li><Link to="/qualifications" className="hover:text-white transition-colors">Qualification Explorer</Link></li>
              <li><Link to="/faqs" className="hover:text-white transition-colors">Frequently Asked Questions</Link></li>
              <li><Link to="/contact" className="hover:text-white transition-colors">Contact &amp; Help</Link></li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-2">
            <div className="text-[14px] font-medium text-white">Portals</div>
            <ul className="space-y-1.5">
              <li><Link to="/login/candidate" className="hover:text-white transition-colors">Candidate Login</Link></li>
              <li><Link to="/signup/candidate" className="hover:text-white transition-colors">Candidate Registration</Link></li>
              <li><Link to="/login/assessor" className="hover:text-white transition-colors">Assessor Portal</Link></li>
              <li><Link to="/login/admin" className="hover:text-white transition-colors">Administrator Portal</Link></li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-2">
            <div className="text-[14px] font-medium text-white">Governance</div>
            <ul className="space-y-1.5">
              <li><Link to="/privacy-policy" className="hover:text-white transition-colors">Privacy Policy</Link></li>
              <li><Link to="/terms" className="hover:text-white transition-colors">Terms of Use</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#94A3B8]">
            <span>Skill2Qualify — Turning Experience into Recognised Competencies</span>
            <span>Not affiliated with NCVET, MSDE, or Skill India Digital unless formally authorised</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
