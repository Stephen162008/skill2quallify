import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { offlineDb, countPendingSyncForUser } from '../lib/offlineDb';
import type { Profile } from '../types/database';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  isOfflineSession: boolean;
  isOnline: boolean;
  pendingSyncCount: number;
  failedSyncCount: number;
  conflictSyncCount: number;
  refreshProfile: (explicitUserId?: string) => Promise<Profile | null>;
  refreshSyncCounts: () => Promise<void>;
  signOut: () => Promise<{ hadUnsyncedDrafts: boolean; unsyncedCount: number }>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const LAST_USER_STORAGE_KEY = 'skillbridge_last_user_id';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOfflineSession, setIsOfflineSession] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [failedSyncCount, setFailedSyncCount] = useState(0);
  const [conflictSyncCount, setConflictSyncCount] = useState(0);
  const loadedUserIdRef = useRef<string | null>(null);

  const refreshSyncCounts = useCallback(async (uid?: string) => {
    const targetId = uid || user?.id || profile?.id;
    if (!targetId) {
      setPendingSyncCount(0);
      setFailedSyncCount(0);
      setConflictSyncCount(0);
      return;
    }
    const counts = await countPendingSyncForUser(targetId);
    setPendingSyncCount(counts.pending);
    setFailedSyncCount(counts.failed);
    setConflictSyncCount(counts.conflict);
  }, [user?.id, profile?.id]);

  const loadProfileForUser = useCallback(async (userId: string): Promise<Profile | null> => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) throw error;
      const loaded = data as Profile;
      loadedUserIdRef.current = userId;
      setProfile(loaded);
      setIsOfflineSession(false);
      localStorage.setItem(LAST_USER_STORAGE_KEY, userId);

      // Cache profile locally for offline session resumption
      await offlineDb.cachedSessions.put({
        userId,
        profile: loaded,
        cachedAt: new Date().toISOString(),
      });
      await refreshSyncCounts(userId);
      return loaded;
    } catch {
      // If offline, fall back to cached session for this userId only
      const cached = await offlineDb.cachedSessions.get(userId);
      if (cached) {
        setProfile(cached.profile);
        setIsOfflineSession(!navigator.onLine);
        await refreshSyncCounts(userId);
        return cached.profile;
      } else {
        setProfile(null);
        await refreshSyncCounts(userId);
        return null;
      }
    }
  }, [refreshSyncCounts]);

  const refreshProfile = useCallback(async (explicitUserId?: string) => {
    const uid = explicitUserId || user?.id || profile?.id;
    if (uid) {
      return await loadProfileForUser(uid);
    }
    return null;
  }, [user?.id, profile?.id, loadProfileForUser]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function init() {
      try {
        const { data } = await supabase.auth.getSession();
        if (!active) return;

        if (data.session?.user) {
          setSession(data.session);
          setUser(data.session.user);
          await loadProfileForUser(data.session.user.id);
        } else if (!navigator.onLine) {
          // Offline fallback: restore last authenticated user if cached locally
          const lastUserId = localStorage.getItem(LAST_USER_STORAGE_KEY);
          if (lastUserId) {
            const cached = await offlineDb.cachedSessions.get(lastUserId);
            if (cached && active) {
              setProfile(cached.profile);
              setIsOfflineSession(true);
              await refreshSyncCounts(lastUserId);
            }
          }
        }
      } catch {
        // Offline recovery
        const lastUserId = localStorage.getItem(LAST_USER_STORAGE_KEY);
        if (lastUserId && active) {
          const cached = await offlineDb.cachedSessions.get(lastUserId);
          if (cached) {
            setProfile(cached.profile);
            setIsOfflineSession(true);
            await refreshSyncCounts(lastUserId);
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    init();

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);

      if (nextSession?.user) {
        const uid = nextSession.user.id;
        // Avoid unmounting the active page when Supabase re-emits SIGNED_IN / TOKEN_REFRESHED on tab focus
        if (loadedUserIdRef.current === uid) {
          setLoading(false);
          return;
        }
        setLoading(true);
        // Defer DB fetch out of Supabase's auth lock callback
        setTimeout(() => {
          if (!active) return;
          loadProfileForUser(uid).finally(() => {
            if (active) setLoading(false);
          });
        }, 0);
      } else if (navigator.onLine) {
        loadedUserIdRef.current = null;
        setProfile(null);
        setIsOfflineSession(false);
        setPendingSyncCount(0);
        setFailedSyncCount(0);
        setConflictSyncCount(0);
        setLoading(false);
      } else {
        setLoading(false);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [loadProfileForUser, refreshSyncCounts]);

  const signOut = useCallback(async () => {
    const uid = user?.id || profile?.id;
    let unsyncedCount = 0;
    if (uid) {
      const counts = await countPendingSyncForUser(uid);
      unsyncedCount = counts.total;
    }

    // IMPORTANT: Never silently delete unsynced IndexedDB drafts or syncQueue items on logout!
    // They remain safely partitioned by ownerUserId in IndexedDB until that user logs back in.
    localStorage.removeItem(LAST_USER_STORAGE_KEY);
    loadedUserIdRef.current = null;
    if (navigator.onLine) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setUser(null);
    setProfile(null);
    setIsOfflineSession(false);
    setPendingSyncCount(0);
    setFailedSyncCount(0);
    setConflictSyncCount(0);

    return { hadUnsyncedDrafts: unsyncedCount > 0, unsyncedCount };
  }, [user?.id, profile?.id]);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        loading,
        isOfflineSession,
        isOnline,
        pendingSyncCount,
        failedSyncCount,
        conflictSyncCount,
        refreshProfile,
        refreshSyncCounts,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
