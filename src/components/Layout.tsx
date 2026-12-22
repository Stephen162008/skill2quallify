import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Wifi,
  WifiOff,
  RefreshCw,
  LogOut,
  ClipboardCheck,
  User,
  Shield,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { syncQueueForUser } from '../lib/syncEngine';

interface LayoutProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
}

export function AppLayout({ children, title, subtitle, actions }: LayoutProps) {
  const {
    profile,
    user,
    isOnline,
    isOfflineSession,
    pendingSyncCount,
    failedSyncCount,
    conflictSyncCount,
    refreshSyncCounts,
    signOut,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [syncing, setSyncing] = useState(false);
  const [logoutWarning, setLogoutWarning] = useState<string | null>(null);

  const activeUserId = user?.id || profile?.id;
  const totalQueued = pendingSyncCount + failedSyncCount + conflictSyncCount;

  const handleManualSync = async () => {
    if (!activeUserId || !isOnline || syncing) return;
    setSyncing(true);
    try {
      await syncQueueForUser(activeUserId);
      await refreshSyncCounts();
    } finally {
      setSyncing(false);
    }
  };

  const handleSignOutClick = async () => {
    if (totalQueued > 0 && !logoutWarning) {
      setLogoutWarning(
        `You have ${totalQueued} unsynced offline item${totalQueued === 1 ? '' : 's'}. Logging out will keep them safely stored under your account on this device (not deleted, and hidden from other accounts). Click "Confirm sign out" to proceed.`
      );
      return;
    }
    setLogoutWarning(null);
    await signOut();
    navigate('/login');
  };

  const navItems = (() => {
    if (!profile) return [];
    if (profile.role === 'candidate') {
      return [
        { to: '/candidate', label: 'My profile & assessments', icon: User },
      ];
    }
    if (profile.role === 'assessor') {
      return [
        { to: '/assessor', label: 'Assigned candidates', icon: ClipboardCheck },
      ];
    }
    if (profile.role === 'admin') {
      return [
        { to: '/admin', label: 'Administration', icon: Shield },
      ];
    }
    return [];
  })();

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FA] text-[#111827]">
      <header className="no-print sticky top-0 z-30 h-14 bg-white border-b border-[#111827]/10">
        <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <Link
              to="/"
              className="flex items-center gap-2.5 text-[#111827] hover:text-[#1E40AF] transition-colors shrink-0"
            >
              <span className="w-7 h-7 rounded-[6px] bg-[#1E40AF] text-white flex items-center justify-center font-mono text-xs font-medium">
                SB
              </span>
              <span className="text-[16px] font-semibold tracking-tight">SkillBridge</span>
            </Link>

            <nav className="hidden sm:flex items-center gap-1" aria-label="Primary">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = location.pathname.startsWith(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`h-9 px-3 rounded-[8px] flex items-center gap-2 text-[14px] transition-colors ${
                      active
                        ? 'bg-[#ECEFF4] text-[#111827] font-medium'
                        : 'text-[#4B5565] hover:bg-[#F5F7FA] hover:text-[#111827]'
                    }`}
                  >
                    <Icon className="w-4 h-4 text-[#6B7487]" strokeWidth={1.5} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Connection & Sync Status */}
            <div className="flex items-center gap-2">
              {isOnline ? (
                <span className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[6px] bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] text-[12px] font-medium">
                  <Wifi className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span className="hidden md:inline">Online</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[6px] bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] text-[12px] font-medium">
                  <WifiOff className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Offline</span>
                </span>
              )}

              {profile?.role === 'assessor' && totalQueued > 0 && (
                <button
                  type="button"
                  onClick={handleManualSync}
                  disabled={!isOnline || syncing}
                  className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[6px] border text-[12px] font-medium transition-colors ${
                    conflictSyncCount > 0 || failedSyncCount > 0
                      ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C] hover:bg-[#FEE2E2]'
                      : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E40AF] hover:bg-[#DBEAFE]'
                  } disabled:opacity-50`}
                  title="Sync pending offline records to Supabase"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`}
                    strokeWidth={1.5}
                  />
                  <span className="tabular-nums">
                    {syncing
                      ? 'Syncing'
                      : conflictSyncCount > 0
                      ? `${conflictSyncCount} conflict`
                      : failedSyncCount > 0
                      ? `${failedSyncCount} failed`
                      : `${pendingSyncCount} pending`}
                  </span>
                </button>
              )}
            </div>

            {profile && (
              <div className="flex items-center gap-2 pl-2 border-l border-[#111827]/10">
                <div className="hidden md:block text-right leading-tight">
                  <div className="text-[13px] font-medium text-[#111827]">
                    {profile.full_name || profile.email}
                  </div>
                  <div className="text-[12px] text-[#6B7487] capitalize">
                    {profile.role}
                    {isOfflineSession ? ' (cached)' : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOutClick}
                  className="h-8 px-2.5 rounded-[6px] border border-[#111827]/10 bg-white hover:bg-[#ECEFF4] text-[#4B5565] text-[13px] flex items-center gap-1.5 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>{logoutWarning ? 'Confirm sign out' : 'Sign out'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {logoutWarning && (
        <div className="no-print bg-[#FFFBEB] border-b border-[#FDE68A] px-4 py-3">
          <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3 text-[13px] text-[#92400E]">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
              <p>{logoutWarning}</p>
            </div>
            <button
              type="button"
              onClick={() => setLogoutWarning(null)}
              className="text-[13px] font-medium underline"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {!isOnline && (
        <div className="no-print bg-[#FFFBEB] border-b border-[#FDE68A] px-4 py-2">
          <div className="max-w-[1440px] mx-auto text-[13px] text-[#92400E] flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            <span>
              Working offline. Text observations and checklist changes are saved locally in IndexedDB and queued for sync. Cloud AI feedback and file uploads require an internet connection.
            </span>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {(title || actions) && (
          <div className="no-print flex flex-wrap items-start justify-between gap-4 mb-6">
            <div>
              {title && (
                <h1 className="text-[24px] sm:text-[28px] font-medium text-[#111827] leading-tight">
                  {title}
                </h1>
              )}
              {subtitle && (
                <p className="mt-1 text-[14px] text-[#4B5565] max-w-2xl">{subtitle}</p>
              )}
            </div>
            {actions && <div className="flex items-center gap-2">{actions}</div>}
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
