import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ClipboardCheck,
  RefreshCw,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  WifiOff,
  FileText,
} from 'lucide-react';
import { AppLayout } from '../components/Layout';
import {
  AssessmentStatusBadge,
  FrameworkSourceBadge,
  SyncStateBadge,
} from '../components/StatusBadges';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { suggestQualificationFrameworks } from '../lib/matcher';
import { offlineDb, type CachedAssessorWorkspace, type SyncQueueItem } from '../lib/offlineDb';
import { syncQueueForUser, resolveSyncConflict } from '../lib/syncEngine';
import type {
  Assessment,
  CandidateProfile,
  Profile,
  QualificationFramework,
} from '../types/database';

interface AssignedCandidateRow {
  assignmentId: string;
  candidate: Profile;
  candidateProfile: CandidateProfile | null;
  assessments: Assessment[];
}

export function AssessorDashboard() {
  const { profile, user, isOnline, refreshSyncCounts } = useAuth();
  const userId = user?.id || profile?.id;
  const navigate = useNavigate();

  const [assigned, setAssigned] = useState<AssignedCandidateRow[]>([]);
  const [frameworks, setFrameworks] = useState<QualificationFramework[]>([]);
  const [cachedWorkspaces, setCachedWorkspaces] = useState<CachedAssessorWorkspace[]>([]);
  const [queueItems, setQueueItems] = useState<SyncQueueItem[]>([]);
  const [selectedFrameworkByCandidate, setSelectedFrameworkByCandidate] = useState<
    Record<string, string>
  >({});
  const [loading, setLoading] = useState(true);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [banner, setBanner] = useState<{ type: 'info' | 'error' | 'success'; text: string } | null>(
    null
  );

  const loadLocalOfflineState = useCallback(async () => {
    if (!userId) return;
    const [workspaces, queue] = await Promise.all([
      offlineDb.cachedWorkspaces.where('ownerUserId').equals(userId).toArray(),
      offlineDb.syncQueue.where('ownerUserId').equals(userId).toArray(),
    ]);
    setCachedWorkspaces(workspaces);
    setQueueItems(queue);
    await refreshSyncCounts();
  }, [userId, refreshSyncCounts]);

  const loadOnlineData = useCallback(async () => {
    if (!userId || !profile?.assessor_approved) {
      setLoading(false);
      return;
    }

    await loadLocalOfflineState();

    if (!navigator.onLine) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [{ data: fwData }, { data: assignData }] = await Promise.all([
        supabase
          .from('qualification_frameworks')
          .select('*')
          .eq('is_active', true)
          .order('title'),
        supabase
          .from('assessor_assignments')
          .select('id, candidate_id, status, notes')
          .eq('assessor_id', userId)
          .in('status', ['active', 'completed']),
      ]);

      const activeFrameworks = (fwData || []) as QualificationFramework[];
      setFrameworks(activeFrameworks);

      const candidateIds = (assignData || []).map((a) => a.candidate_id);
      if (candidateIds.length === 0) {
        setAssigned([]);
        return;
      }

      const [{ data: profilesData }, { data: cpData }, { data: assessData }] = await Promise.all([
        supabase.from('profiles').select('*').in('id', candidateIds),
        supabase.from('candidate_profiles').select('*').in('user_id', candidateIds),
        supabase
          .from('assessments')
          .select('*')
          .eq('assessor_id', userId)
          .in('candidate_id', candidateIds)
          .order('created_at', { ascending: false }),
      ]);

      const profileMap = new Map((profilesData || []).map((p) => [p.id, p as Profile]));
      const cpMap = new Map((cpData || []).map((c) => [c.user_id, c as CandidateProfile]));

      const rows: AssignedCandidateRow[] = (assignData || [])
        .map((a) => {
          const cand = profileMap.get(a.candidate_id);
          if (!cand) return null;
          const cp = cpMap.get(a.candidate_id) || null;
          const candAssessments = (assessData || []).filter(
            (as) => as.candidate_id === a.candidate_id
          ) as Assessment[];
          return {
            assignmentId: a.id,
            candidate: cand,
            candidateProfile: cp,
            assessments: candAssessments,
          };
        })
        .filter((r): r is AssignedCandidateRow => r !== null);

      setAssigned(rows);

      // Pre-populate suggested frameworks
      const defaults: Record<string, string> = {};
      for (const row of rows) {
        if (row.candidateProfile) {
          const match = suggestQualificationFrameworks(row.candidateProfile, activeFrameworks);
          if (match.topSuggestion) {
            defaults[row.candidate.id] = match.topSuggestion.framework.id;
          }
        }
      }
      setSelectedFrameworkByCandidate((prev) => ({ ...defaults, ...prev }));
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load assigned candidates.',
      });
    } finally {
      setLoading(false);
    }
  }, [userId, profile?.assessor_approved, loadLocalOfflineState]);

  useEffect(() => {
    loadOnlineData();
  }, [loadOnlineData]);

  const handleStartAssessment = async (row: AssignedCandidateRow) => {
    if (!userId || !isOnline) return;
    const chosenFwId = selectedFrameworkByCandidate[row.candidate.id] || frameworks[0]?.id;
    if (!chosenFwId) {
      setBanner({ type: 'error', text: 'Select a qualification framework first.' });
      return;
    }

    setStartingId(row.candidate.id);
    setBanner(null);
    try {
      const match = row.candidateProfile
        ? suggestQualificationFrameworks(row.candidateProfile, frameworks)
        : null;
      const topFwId = match?.topSuggestion?.framework.id || null;
      const reason =
        match?.topSuggestion?.framework.id === chosenFwId
          ? match.topSuggestion.reasons.join(' ')
          : 'Selected manually by assigned assessor.';

      const { data, error } = await supabase
        .from('assessments')
        .insert({
          candidate_id: row.candidate.id,
          assessor_id: userId,
          framework_id: chosenFwId,
          suggested_framework_id: topFwId,
          framework_selection_reason: reason,
          status: 'in_progress',
        })
        .select('*')
        .single();

      if (error) throw error;
      navigate(`/assessor/assessment/${data.id}`);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to start assessment.',
      });
    } finally {
      setStartingId(null);
    }
  };

  const handleRunSync = async () => {
    if (!userId || !isOnline || syncing) return;
    setSyncing(true);
    setBanner(null);
    try {
      const res = await syncQueueForUser(userId);
      await loadLocalOfflineState();
      if (res.conflicts > 0) {
        setBanner({
          type: 'error',
          text: `Synced ${res.synced} item(s). ${res.conflicts} conflict(s) require human review below.`,
        });
      } else if (res.failed > 0) {
        setBanner({
          type: 'error',
          text: `Synced ${res.synced} item(s), ${res.failed} failed. You can retry safely without creating duplicates.`,
        });
      } else {
        setBanner({
          type: 'success',
          text: `Synchronized ${res.synced} queued record(s) to Supabase.`,
        });
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleResolveConflict = async (opId: string, resolution: 'keep_local' | 'keep_server') => {
    if (!userId || !isOnline) return;
    try {
      await resolveSyncConflict(userId, opId, resolution);
      await loadLocalOfflineState();
      setBanner({
        type: 'success',
        text:
          resolution === 'keep_local'
            ? 'Conflict resolved using your local draft (logged in audit trail).'
            : 'Conflict resolved using the latest server version.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to resolve conflict.',
      });
    }
  };

  if (profile && !profile.assessor_approved) {
    return (
      <AppLayout title="Assessor access pending approval">
        <div className="max-w-xl bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-3">
          <div className="flex items-center gap-2 text-[#B45309] font-medium text-[15px]">
            <AlertTriangle className="w-5 h-5" strokeWidth={1.5} />
            <span>Your assessor account is not approved yet</span>
          </div>
          <p className="text-[14px] text-[#4B5565]">
            For security, assessor accounts must be approved by an administrator before viewing assigned candidates or recording assessments. Contact your SkillBridge admin to enable your access.
          </p>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout
      title="Assessor workspace"
      subtitle="Review assigned candidates, confirm qualification frameworks, and conduct rubric-based assessments online or offline."
      actions={
        queueItems.length > 0 ? (
          <button
            type="button"
            disabled={!isOnline || syncing}
            onClick={handleRunSync}
            className="h-9 px-4 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] disabled:opacity-50 text-white text-[13px] font-medium inline-flex items-center gap-2 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} strokeWidth={1.5} />
            <span>{syncing ? 'Syncing...' : `Sync now (${queueItems.length})`}</span>
          </button>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {banner && (
          <div
            className={`p-3.5 rounded-[10px] border text-[13px] flex items-start gap-2 ${
              banner.type === 'success'
                ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                : banner.type === 'error'
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E40AF]'
            }`}
          >
            <span>{banner.text}</span>
          </div>
        )}

        {/* Sync Queue & Conflict Review Panel */}
        {queueItems.length > 0 && (
          <section className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[15px] font-medium text-[#111827]">
                  Offline synchronization queue ({queueItems.length})
                </h2>
                <p className="text-[13px] text-[#4B5565]">
                  Changes saved on this device under your account. Retrying uses unique operation IDs to prevent duplicate records.
                </p>
              </div>
              <button
                type="button"
                disabled={!isOnline || syncing}
                onClick={handleRunSync}
                className="h-8 px-3 rounded-[6px] border border-[#111827]/15 bg-white hover:bg-[#ECEFF4] disabled:opacity-50 text-[13px] font-medium inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} strokeWidth={1.5} />
                <span>Retry / Sync</span>
              </button>
            </div>

            <div className="divide-y divide-[#111827]/10 border border-[#111827]/10 rounded-[8px]">
              {queueItems.map((item) => (
                <div key={item.operationId} className="p-3.5 bg-[#F5F7FA]/60 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[13px]">
                      <span className="font-mono text-[#6B7487]">op:{item.operationId.slice(0, 8)}</span>{' '}
                      <span className="font-medium text-[#111827]">
                        Competency evaluation update
                      </span>
                      <span className="text-[#6B7487]">
                        {' '}· Saved {new Date(item.updatedAt).toLocaleTimeString()}
                      </span>
                    </div>
                    <SyncStateBadge
                      state={
                        item.status === 'conflict'
                          ? 'conflict'
                          : item.status === 'failed'
                          ? 'sync_failed'
                          : item.status === 'syncing'
                          ? 'syncing'
                          : 'pending_sync'
                      }
                    />
                  </div>

                  {item.errorMessage && (
                    <div className="text-[12px] text-[#B91C1C]">{item.errorMessage}</div>
                  )}

                  {item.status === 'conflict' && (
                    <div className="p-3 rounded-[8px] bg-white border border-[#FECACA] space-y-2 text-[12px]">
                      <div className="font-medium text-[#111827]">
                        Version conflict — choose which version to keep:
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="p-2.5 rounded-[6px] bg-[#EFF6FF] border border-[#BFDBFE]">
                          <div className="font-medium text-[#1E40AF]">Your local offline draft</div>
                          <div className="mt-1 text-[#111827]">
                            Status: {String(item.payload.status || '—')} | Decision:{' '}
                            {String(item.payload.human_decision || 'Pending')}
                          </div>
                          <div className="mt-0.5 text-[#4B5565] line-clamp-2">
                            Notes: {String(item.payload.assessor_observations || '—')}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-[6px] bg-[#F5F7FA] border border-[#111827]/10">
                          <div className="font-medium text-[#111827]">Latest server version</div>
                          <div className="mt-1 text-[#111827]">
                            Status: {String(item.conflictServerSnapshot?.status || '—')} | Decision:{' '}
                            {String(item.conflictServerSnapshot?.human_decision || 'Pending')}
                          </div>
                          <div className="mt-0.5 text-[#4B5565] line-clamp-2">
                            Notes: {String(item.conflictServerSnapshot?.assessor_observations || '—')}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          disabled={!isOnline}
                          onClick={() => handleResolveConflict(item.operationId, 'keep_local')}
                          className="h-8 px-3 rounded-[6px] bg-[#1E40AF] text-white font-medium disabled:opacity-50"
                        >
                          Keep my local changes
                        </button>
                        <button
                          type="button"
                          disabled={!isOnline}
                          onClick={() => handleResolveConflict(item.operationId, 'keep_server')}
                          className="h-8 px-3 rounded-[6px] border border-[#111827]/15 bg-white text-[#111827] font-medium disabled:opacity-50"
                        >
                          Keep server version
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Offline Cached Assessments view */}
        {!isOnline && (
          <section className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#B45309]">
              <WifiOff className="w-5 h-5" strokeWidth={1.5} />
              <h2 className="text-[16px] font-medium">Prepared offline assessments</h2>
            </div>
            <p className="text-[13px] text-[#4B5565]">
              Any assessment you opened while online is cached locally for your account so you can continue recording practical observations offline.
            </p>
            {cachedWorkspaces.length === 0 ? (
              <div className="p-4 rounded-[8px] bg-[#F5F7FA] text-[13px] text-[#4B5565]">
                No assessments have been cached on this device for your account yet. Open an assessment once while online to prepare it for offline field use.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {cachedWorkspaces.map((ws) => (
                  <div
                    key={ws.key}
                    className="p-4 rounded-[10px] border border-[#111827]/10 bg-[#F5F7FA] flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-[15px] font-medium text-[#111827]">
                        {ws.candidateUser?.full_name || ws.candidateUser?.email || 'Candidate'}
                      </div>
                      <div className="text-[13px] text-[#4B5565]">{ws.framework.title}</div>
                      <div className="text-[12px] text-[#6B7487] mt-1">
                        Cached {new Date(ws.cachedAt).toLocaleString()}
                      </div>
                    </div>
                    <Link
                      to={`/assessor/assessment/${ws.assessmentId}`}
                      className="h-9 px-3.5 rounded-[8px] bg-[#1E40AF] text-white text-[13px] font-medium inline-flex items-center gap-1.5 shrink-0"
                    >
                      <span>Continue offline</span>
                      <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Online Assigned Candidates List */}
        {isOnline && (
          <section className="space-y-4">
            <h2 className="text-[16px] font-medium text-[#111827]">
              Assigned candidates ({assigned.length})
            </h2>

            {loading ? (
              <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 text-[14px] text-[#4B5565]">
                Loading assigned candidates...
              </div>
            ) : assigned.length === 0 ? (
              <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 text-[14px] text-[#4B5565]">
                No candidates are currently assigned to you. An administrator can assign candidates from the Admin dashboard.
              </div>
            ) : (
              <div className="space-y-4">
                {assigned.map((row) => {
                  const cp = row.candidateProfile;
                  const match = cp ? suggestQualificationFrameworks(cp, frameworks) : null;
                  const latestAssessment = row.assessments[0];

                  return (
                    <div
                      key={row.assignmentId}
                      className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="text-[17px] font-medium text-[#111827]">
                              {row.candidate.full_name || row.candidate.email}
                            </h3>
                            <span className="text-[13px] text-[#6B7487]">{row.candidate.email}</span>
                          </div>
                          <div className="text-[13px] text-[#4B5565] mt-1">
                            {cp ? (
                              <>
                                Declared trade: <strong className="font-medium text-[#111827]">{cp.trade}</strong> ·{' '}
                                <span className="tabular-nums">{cp.years_experience} yrs</span> experience ·{' '}
                                {cp.self_declaration_submitted ? (
                                  <span className="text-[#15803D]">Self-declaration submitted</span>
                                ) : (
                                  <span className="text-[#B45309]">Self-declaration draft</span>
                                )}
                              </>
                            ) : (
                              <span>Candidate has not completed their self-declaration yet.</span>
                            )}
                          </div>
                        </div>

                        {latestAssessment && (
                          <div className="flex items-center gap-2">
                            <AssessmentStatusBadge status={latestAssessment.status} />
                            <Link
                              to={`/assessor/assessment/${latestAssessment.id}`}
                              className="h-9 px-3.5 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
                            >
                              <ClipboardCheck className="w-4 h-4" strokeWidth={1.5} />
                              <span>Open assessment</span>
                            </Link>
                            <Link
                              to={`/profile/${latestAssessment.id}`}
                              className="h-9 px-3 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#ECEFF4] text-[#111827] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
                            >
                              <FileText className="w-4 h-4 text-[#4B5565]" strokeWidth={1.5} />
                              <span>Profile</span>
                            </Link>
                          </div>
                        )}
                      </div>

                      {/* Transparent Qualification-Pack Mapping Suggestion */}
                      {!latestAssessment && (
                        <div className="p-4 rounded-[10px] bg-[#F5F7FA] border border-[#111827]/10 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-[13px] font-medium text-[#111827]">
                              Qualification framework suggestion (rules-based matcher)
                            </div>
                            {match?.topSuggestion && (
                              <FrameworkSourceBadge
                                isVerified={match.topSuggestion.framework.is_verified}
                                label={match.topSuggestion.framework.source_status_label}
                              />
                            )}
                          </div>

                          {match?.noSuitableMatch ? (
                            <div className="text-[13px] text-[#B45309] flex items-start gap-2">
                              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                              <span>{match.uncertaintyNote}</span>
                            </div>
                          ) : match?.topSuggestion ? (
                            <div className="space-y-1.5 text-[13px] text-[#4B5565]">
                              <div className="text-[#111827] font-medium">
                                Suggested: {match.topSuggestion.framework.title}
                              </div>
                              <ul className="list-disc pl-5 space-y-0.5">
                                {match.topSuggestion.reasons.map((r, i) => (
                                  <li key={i}>{r}</li>
                                ))}
                              </ul>
                              {match.uncertaintyNote && (
                                <div className="text-[#B45309] pt-1">{match.uncertaintyNote}</div>
                              )}
                            </div>
                          ) : (
                            <div className="text-[13px] text-[#4B5565]">
                              Candidate self-declaration is empty. You can still select a framework manually.
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#111827]/10">
                            <select
                              value={selectedFrameworkByCandidate[row.candidate.id] || frameworks[0]?.id || ''}
                              onChange={(e) =>
                                setSelectedFrameworkByCandidate((prev) => ({
                                  ...prev,
                                  [row.candidate.id]: e.target.value,
                                }))
                              }
                              className="flex-1 min-w-[240px] h-9 px-3 rounded-[8px] border border-[#111827]/15 bg-white text-[13px]"
                            >
                              {frameworks.map((fw) => (
                                <option key={fw.id} value={fw.id}>
                                  {fw.title} ({fw.is_verified ? 'Verified' : 'Illustrative demo'})
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              disabled={startingId === row.candidate.id || frameworks.length === 0}
                              onClick={() => handleStartAssessment(row)}
                              className="h-9 px-4 rounded-[8px] bg-[#1E40AF] hover:bg-[#1E3A8A] disabled:opacity-50 text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
                            >
                              <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
                              <span>
                                {startingId === row.candidate.id
                                  ? 'Starting...'
                                  : 'Confirm framework & start assessment'}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </AppLayout>
  );
}
