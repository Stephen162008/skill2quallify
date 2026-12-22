import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LogOut,
  Wifi,
  WifiOff,
  AlertTriangle,
  Menu,
  X,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export interface PortalNavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  group?: string;
  badge?: number;
}

interface PortalShellProps {
  portalTitle: string;
  roleLabel: string;
  navItems: PortalNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  pageTitle: string;
  pageSubtitle?: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

export function PortalShell({
  portalTitle,
  roleLabel,
  navItems,
  activeId,
  onSelect,
  pageTitle,
  pageSubtitle,
  headerActions,
  children,
}: PortalShellProps) {
  const { profile, signOut, isOnline, pendingSyncCount, conflictSyncCount } = useAuth();
  const navigate = useNavigate();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  // Group nav items preserving order
  const groups: { title: string | null; items: PortalNavItem[] }[] = [];
  for (const item of navItems) {
    const g = item.group || null;
    const last = groups[groups.length - 1];
    if (!last || last.title !== g) {
      groups.push({ title: g, items: [item] });
    } else {
      last.items.push(item);
    }
  }

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-4 py-4 border-b border-[#111827]/10 flex items-center justify-between gap-2">
        <Link to="/" className="flex items-center gap-2 min-w-0">
          <img src="/logo.png" alt="Skill2Qualify" className="h-8 w-auto object-contain" />
        </Link>
        <span className="px-2 py-0.5 rounded-[6px] bg-[#EEF3F9] text-[#0B2545] text-[11px] font-medium shrink-0">
          {roleLabel}
        </span>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5" aria-label={portalTitle}>
        {groups.map((grp, gi) => (
          <div key={grp.title || gi}>
            {grp.title && (
              <div className="px-2.5 mb-1.5 text-[11px] font-medium text-[#64748B]">
                {grp.title}
              </div>
            )}
            <div className="space-y-0.5">
              {grp.items.map((item) => {
                const Icon = item.icon;
                const active = item.id === activeId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full min-h-[36px] px-2.5 py-1.5 rounded-[8px] text-[13px] flex items-center justify-between gap-2 text-left transition-colors ${
                      active
                        ? 'bg-[#0B2545] text-white font-medium'
                        : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#111827]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${active ? 'text-[#D99B16]' : 'text-[#64748B]'}`}
                        strokeWidth={1.5}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-[6px] text-[11px] font-mono tabular-nums ${
                          active ? 'bg-white/15 text-white' : 'bg-[#FEF3C7] text-[#92400E]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-[#111827]/10 bg-[#F8FAFC] text-[11px] text-[#64748B] leading-relaxed">
        Skill2Qualify RPL Support Portal. Official certification rests with recognised Awarding Bodies.
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-[#111827] flex flex-col">
      {/* Top utility bar */}
      <div className="bg-[#1C2434] text-[#E2E8F0] text-[11px] px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <span>Skill2Qualify — {portalTitle}</span>
        <span>AI insights are advisory only · Authorised assessors &amp; Awarding Bodies hold final authority</span>
      </div>

      <div className="flex-1 flex min-h-0">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-[264px] shrink-0 bg-white border-r border-[#111827]/10 print:hidden">
          <div className="sticky top-0 h-screen">{renderSidebarContent()}</div>
        </aside>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden flex bg-black/40"
            onClick={() => setMobileNavOpen(false)}
          >
            <div
              className="w-[280px] max-w-[85vw] bg-white h-full shadow-xl flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-end p-2 border-b border-[#111827]/10">
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close navigation menu"
                  className="h-9 w-9 rounded-[8px] inline-flex items-center justify-center text-[#111827]"
                >
                  <X className="w-5 h-5" strokeWidth={1.5} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">{renderSidebarContent()}</div>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top workspace header */}
          <header className="sticky top-0 z-20 h-16 bg-white border-b border-[#111827]/10 px-4 sm:px-6 flex items-center justify-between gap-3 print:hidden">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden h-10 w-10 rounded-[8px] border border-[#111827]/12 bg-white inline-flex items-center justify-center shrink-0"
              >
                <Menu className="w-5 h-5" strokeWidth={1.5} />
              </button>
              <div className="min-w-0">
                <div className="text-[15px] font-medium text-[#111827] truncate">{pageTitle}</div>
                {pageSubtitle && (
                  <div className="text-[12px] text-[#64748B] truncate hidden sm:block">{pageSubtitle}</div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] border text-[12px] font-medium ${
                  isOnline
                    ? 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]'
                    : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
                }`}
              >
                {isOnline ? (
                  <Wifi className="w-3.5 h-3.5" strokeWidth={1.5} />
                ) : (
                  <WifiOff className="w-3.5 h-3.5" strokeWidth={1.5} />
                )}
                <span className="hidden sm:inline">{isOnline ? 'Online' : 'Offline mode'}</span>
              </div>

              {pendingSyncCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border bg-[#FFFBEB] text-[#92400E] border-[#FDE68A] text-[12px] font-medium tabular-nums">
                  <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>{pendingSyncCount} pending</span>
                </span>
              )}

              {conflictSyncCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] text-[12px] font-medium tabular-nums">
                  <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>{conflictSyncCount} conflict</span>
                </span>
              )}

              {profile && (
                <div className="hidden md:flex flex-col items-end leading-tight pl-1">
                  <span className="text-[13px] font-medium text-[#111827] max-w-[160px] truncate">
                    {profile.full_name || profile.email}
                  </span>
                  <span className="text-[11px] text-[#64748B] capitalize">{profile.role}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleSignOut}
                className="h-9 px-3 rounded-[8px] border border-[#111827]/12 bg-white hover:bg-[#F1F5F9] text-[13px] font-medium text-[#111827] inline-flex items-center gap-1.5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5 text-[#475569]" strokeWidth={1.5} />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </header>

          {/* Main scrollable body */}
          <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
            {headerActions && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div className="sm:hidden">
                  {pageSubtitle && <p className="text-[13px] text-[#475569]">{pageSubtitle}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2 ml-auto">{headerActions}</div>
              </div>
            )}
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
