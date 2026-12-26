import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Briefcase,
  FolderCheck,
  Sparkles,
  BookOpen,
  ClipboardCheck,
  Calendar,
  Scale,
  BadgeCheck,
  FileText,
  History,
  Bell,
  User,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { PortalShell, type PortalNavItem } from '../../components/PortalShell';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import { offlineDb, type SyncQueueItem } from '../../lib/offlineDb';
import { syncQueueForUser, resolveSyncConflict } from '../../lib/syncEngine';
import type {
  Assessment,
  AssessmentAgency,
  AuditLogRecord,
  AwardingBody,
  CandidateEvidenceFile,
  CandidateIdentifiedSkill,
  ExperienceRecord,
  ExtendedFrameworkCompetency,
  ExtendedProfile,
  ExtendedQualificationFramework,
  NotificationRecord,
  QualificationMatch,
} from '../../types/platform';
import {
  AssessorEvidenceSection,
  AssessorExperienceReview,
  AssessorFrameworkSection,
  AssessorMappingReview,
} from './AssessorReviewSections';
import {
  AssessorAssessmentsAndScheduling,
  AssessorReportsAndHistory,
} from './AssessorAssessmentSections';
import { AssessorCalibrationPanel } from '../../components/AssessorCalibrationPanel';

export function AssessorPortal() {
  const { profile, user, isOnline, refreshSyncCounts } = useAuth();
  const userId = user?.id || profile?.id || '';

  const [section, setSection] = useState('dashboard');
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [candidates, setCandidates] = useState<ExtendedProfile[]>([]);
  const [experiences, setExperiences] = useState<ExperienceRecord[]>([]);
  const [docs, setDocs] = useState<CandidateEvidenceFile[]>([]);
  const [skills, setSkills] = useState<CandidateIdentifiedSkill[]>([]);
  const [matches, setMatches] = useState<QualificationMatch[]>([]);
  const [frameworks, setFrameworks] = useState<ExtendedQualificationFramework[]>([]);
  const [competencies, setCompetencies] = useState<ExtendedFrameworkCompetency[]>([]);
  const [awardingBodies, setAwardingBodies] = useState<AwardingBody[]>([]);
  const [agencies, setAgencies] = useState<AssessmentAgency[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [queueItems, setQueueItems] = useState<SyncQueueItem[]>([]);

  const [selectedCandidateId, setSelectedCandidateId] = useState('');
  const [selectedFrameworkId, setSelectedFrameworkId] = useState('');

  const loadAll = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const q = await offlineDb.syncQueue.where('ownerUserId').equals(userId).toArray();
      setQueueItems(q);
      await refreshSyncCounts();

      if (!navigator.onLine) {
        setLoading(false);
        return;
      }

      const [
        { data: assignRows },
        { data: fwRows },
        { data: compRows },
        { data: abRows },
        { data: aaRows },
        { data: assessRows },
        { data: auditRows },
        { data: notifRows },
      ] = await Promise.all([
        supabase.from('assessor_assignments').select('candidate_id').eq('assessor_id', userId).in('status', ['active', 'completed']),
        supabase.from('qualification_frameworks').select('*').eq('is_active', true).order('title'),
        supabase.from('framework_competencies').select('*').order('sort_order'),
        supabase.from('awarding_bodies').select('*').order('name'),
        supabase.from('assessment_agencies').select('*').order('name'),
        supabase.from('assessments').select('*').eq('assessor_id', userId).order('updated_at', { ascending: false }),
        supabase.from('audit_logs').select('*').eq('actor_id', userId).order('created_at', { ascending: false }).limit(50),
        supabase.from('notifications').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
      ]);

      const candIds = Array.from(new Set((assignRows || []).map((r) => r.candidate_id)));
      setFrameworks((fwRows || []) as ExtendedQualificationFramework[]);
      setCompetencies((compRows || []) as ExtendedFrameworkCompetency[]);
      setAwardingBodies((abRows || []) as AwardingBody[]);
      setAgencies((aaRows || []) as AssessmentAgency[]);
      setAssessments((assessRows || []) as Assessment[]);
      setAuditLogs((auditRows || []) as AuditLogRecord[]);
      setNotifications((notifRows || []) as NotificationRecord[]);

      if (candIds.length > 0) {
        const [{ data: cProfs }, { data: exps }, { data: cDocs }, { data: cSkills }, { data: cMatches }] =
          await Promise.all([
            supabase.from('profiles').select('*').in('id', candIds),
            supabase.from('experiences').select('*').in('user_id', candIds).order('created_at', { ascending: false }),
            supabase.from('candidate_evidence_files').select('*').in('user_id', candIds).order('uploaded_at', { ascending: false }),
            supabase.from('candidate_identified_skills').select('*').in('user_id', candIds),
            supabase.from('qualification_matches').select('*').in('user_id', candIds).order('overall_score', { ascending: false }),
          ]);
        setCandidates((cProfs || []) as ExtendedProfile[]);
        setExperiences((exps || []) as ExperienceRecord[]);
        setDocs((cDocs || []) as CandidateEvidenceFile[]);
        setSkills((cSkills || []) as CandidateIdentifiedSkill[]);
        setMatches((cMatches || []) as QualificationMatch[]);
      } else {
        setCandidates([]);
        setExperiences([]);
        setDocs([]);
        setSkills([]);
        setMatches([]);
      }
    } finally {
      setLoading(false);
    }
  }, [userId, refreshSyncCounts]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleRunSync = async () => {
    if (!isOnline || syncing) return;
    setSyncing(true);
    try {
      const res = await syncQueueForUser(userId);
      await loadAll();
      setBanner({
        type: res.conflicts > 0 || res.failed > 0 ? 'error' : 'success',
        text: `Synced ${res.synced} evaluation(s). Conflicts: ${res.conflicts}, Failed: ${res.failed}.`,
      });
    } finally {
      setSyncing(false);
    }
  };

  const pendingEvidenceCount = docs.filter((d) => d.verification_status !== 'verified').length;
  const pendingMappingCount = matches.filter((m) => m.assessor_review_status === 'pending').length;
  const unreadNotifs = notifications.filter((n) => !n.is_read).length;

  const navItems: PortalNavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Overview' },
    { id: 'candidates', label: 'Assigned Candidates', icon: Users, group: 'Candidate Review', badge: candidates.length || undefined },
    { id: 'experience', label: 'Experience Review', icon: Briefcase, group: 'Candidate Review' },
    { id: 'evidence', label: 'Evidence Verification', icon: FolderCheck, group: 'Candidate Review', badge: pendingEvidenceCount || undefined },
    { id: 'mapping', label: 'Skills & Mapping Review', icon: Sparkles, group: 'Candidate Review', badge: pendingMappingCount || undefined },
    { id: 'framework', label: 'Qualification Framework', icon: BookOpen, group: 'Assessment' },
    { id: 'assessments', label: 'Assessment Management', icon: ClipboardCheck, group: 'Assessment' },
    { id: 'scheduling', label: 'Assessment Scheduling', icon: Calendar, group: 'Assessment' },
    { id: 'rubric', label: 'Rubric Evaluation', icon: Scale, group: 'Assessment' },
    { id: 'verification', label: 'Competency Verification', icon: BadgeCheck, group: 'Assessment' },
    { id: 'calibration', label: 'Scoring Calibration', icon: Scale, group: 'Assessment' },
    { id: 'reports', label: 'Assessment Reports', icon: FileText, group: 'Records' },
    { id: 'history', label: 'Assessment History', icon: History, group: 'Records' },
    { id: 'notifications', label: 'Notifications', icon: Bell, group: 'Account', badge: unreadNotifs || undefined },
    { id: 'profile', label: 'My Profile', icon: User, group: 'Account' },
  ];

  const activeNav = navItems.find((n) => n.id === section) || navItems[0];

  return (
    <PortalShell
      portalTitle="Authorised Assessor Portal"
      roleLabel="Assessor"
      navItems={navItems}
      activeId={section}
      onSelect={(id) => {
        setSection(id);
        setBanner(null);
      }}
      pageTitle={activeNav.label}
      pageSubtitle="Evaluate assigned candidates against approved frameworks, verify evidence, and record final human decisions."
      headerActions={
        queueItems.length > 0 ? (
          <button
            type="button"
            disabled={!isOnline || syncing}
            onClick={handleRunSync}
            className="h-9 px-3.5 rounded-[8px] bg-[#0B2545] text-white text-[13px] font-medium inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} strokeWidth={1.5} />
            <span>Sync {queueItems.length} offline draft(s)</span>
          </button>
        ) : undefined
      }
    >
      {banner && (
        <div className={`mb-5 p-3.5 rounded-[10px] border text-[13px] flex items-center gap-2 ${banner.type === 'success' ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]' : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'}`}>
          {banner.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} /> : <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />}
          <span>{banner.text}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 text-[14px] text-[#475569]">
          Loading assessor workspace...
        </div>
      ) : section === 'dashboard' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              ['Assigned Candidates', candidates.length, 'candidates'],
              ['Pending Evidence Review', pendingEvidenceCount, 'evidence'],
              ['Pending Mapping Reviews', pendingMappingCount, 'mapping'],
              ['Scheduled Assessments', assessments.filter((a) => Boolean((a as Assessment & { scheduled_at?: string }).scheduled_at)).length, 'scheduling'],
              ['In-Progress Evaluations', assessments.filter((a) => !a.signed_off).length, 'rubric'],
              ['Signed-Off Outcomes', assessments.filter((a) => a.signed_off).length, 'reports'],
              ['Offline Queued Drafts', queueItems.length, 'profile'],
              ['Unread Notifications', unreadNotifs, 'notifications'],
            ].map(([label, val, target]) => (
              <button
                key={label as string}
                type="button"
                onClick={() => setSection(target as string)}
                className="bg-white rounded-[12px] border border-[#111827]/10 p-4 text-left hover:border-[#1D5FA7]/40 transition-colors"
              >
                <div className="text-[12px] text-[#64748B]">{label}</div>
                <div className="text-[26px] font-medium text-[#111827] tabular-nums mt-1">{val}</div>
              </button>
            ))}
          </div>

          <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5 text-[13px] text-[#475569]">
            <strong className="text-[#111827]">Assessor Authority Notice:</strong> You only see candidates explicitly assigned to you. AI potential skills and MiniLM semantic similarity scores are advisory aids — never use similarity scores as assessment marks, and never represent Skill2Qualify as issuing official certificates.
          </div>
        </div>
      ) : section === 'candidates' ? (
        <div className="space-y-3">
          {candidates.length === 0 ? (
            <div className="bg-white rounded-[12px] border border-[#111827]/10 p-8 text-center text-[14px] text-[#475569]">
              No candidates are currently assigned to you. Contact the Platform Administrator.
            </div>
          ) : (
            candidates.map((c) => {
              const candMatch = matches.find((m) => m.user_id === c.id);
              const candAssess = assessments.find((a) => a.candidate_id === c.id);
              return (
                <div key={c.id} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 flex flex-wrap items-center justify-between gap-4 text-[13px]">
                  <div>
                    <div className="text-[15px] font-medium text-[#111827]">{c.full_name || c.email}</div>
                    <div className="text-[12px] text-[#64748B]">{c.email} · {c.location || c.district || 'Location not provided'}</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCandidateId(c.id);
                        setSection('experience');
                      }}
                      className="h-9 px-3 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] font-medium"
                    >
                      Experience
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (candAssess?.framework_id) setSelectedFrameworkId(candAssess.framework_id);
                        else if (candMatch?.framework_id) setSelectedFrameworkId(candMatch.framework_id);
                        setSection('framework');
                      }}
                      className="h-9 px-3 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] font-medium"
                    >
                      Load Framework
                    </button>
                    {candAssess ? (
                      <Link
                        to={`/assessor/assessment/${candAssess.id}`}
                        className="h-9 px-3.5 rounded-[8px] bg-[#1D5FA7] text-white text-[12px] font-medium inline-flex items-center"
                      >
                        Evaluate Rubric
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSection('assessments')}
                        className="h-9 px-3.5 rounded-[8px] bg-[#0B2545] text-white text-[12px] font-medium"
                      >
                        Start Assessment
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : section === 'experience' ? (
        <AssessorExperienceReview
          candidates={candidates}
          experiences={experiences}
          selectedCandidateId={selectedCandidateId}
          onSelectCandidate={setSelectedCandidateId}
        />
      ) : section === 'evidence' ? (
        <AssessorEvidenceSection
          assessorId={userId}
          candidates={candidates}
          docs={docs}
          competencies={competencies}
          onReload={loadAll}
          onBanner={setBanner}
        />
      ) : section === 'mapping' ? (
        <AssessorMappingReview
          assessorId={userId}
          candidates={candidates}
          skills={skills}
          matches={matches}
          frameworks={frameworks}
          onReload={loadAll}
          onBanner={setBanner}
        />
      ) : section === 'framework' ? (
        <AssessorFrameworkSection
          frameworks={frameworks}
          competencies={competencies}
          awardingBodies={awardingBodies}
          agencies={agencies}
          selectedFrameworkId={selectedFrameworkId}
          onSelectFramework={setSelectedFrameworkId}
        />
      ) : section === 'assessments' || section === 'scheduling' || section === 'rubric' || section === 'verification' ? (
        <AssessorAssessmentsAndScheduling
          assessorId={userId}
          candidates={candidates}
          frameworks={frameworks}
          assessments={assessments}
          mode={section === 'scheduling' ? 'scheduling' : 'management'}
          onReload={loadAll}
          onBanner={setBanner}
        />
      ) : section === 'reports' || section === 'history' ? (
        <AssessorReportsAndHistory
          assessments={assessments}
          candidates={candidates}
          frameworks={frameworks}
          auditLogs={auditLogs}
          onBanner={setBanner}
        />
      ) : section === 'notifications' ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 divide-y divide-[#111827]/10">
          {notifications.length === 0 ? (
            <div className="p-6 text-[13px] text-[#475569]">No notifications yet.</div>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className="p-4 text-[13px]">
                <div className="font-medium text-[#111827]">{n.title}</div>
                <p className="text-[#475569] mt-0.5">{n.message}</p>
              </div>
            ))
          )}
        </div>
      ) : section === 'calibration' ? (
        <AssessorCalibrationPanel assessorId={userId} />
      ) : (
        <div className="space-y-5">
          <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-2 text-[13px]">
            <h2 className="text-[16px] font-medium text-[#111827]">Assessor Profile &amp; Credentials</h2>
            <div><strong>Name:</strong> {profile?.full_name || '—'}</div>
            <div><strong>Email:</strong> {profile?.email || '—'}</div>
            <div><strong>Assessor Registration ID:</strong> <span className="font-mono">{profile?.assessor_reg_id || 'Pending'}</span></div>
            <div><strong>Sector / Trade Expertise:</strong> {profile?.assessor_sector || 'General'}</div>
            <div><strong>Approval Status:</strong> {profile?.assessor_approved ? 'Approved Active Assessor' : 'Pending Approval'}</div>
          </div>

          {queueItems.length > 0 && (
            <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
              <div className="text-[15px] font-medium text-[#111827]">Offline Sync Queue ({queueItems.length})</div>
              {queueItems.map((q) => (
                <div key={q.operationId} className="p-3 rounded-[8px] bg-[#F4F6F9] flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <div>
                    <span className="font-mono">{q.entityType}</span> · status: <strong>{q.status}</strong>
                    {q.errorMessage && <div className="text-[#B91C1C]">{q.errorMessage}</div>}
                  </div>
                  {q.status === 'conflict' && (
                    <div className="flex gap-2">
                      <button type="button" onClick={async () => { await resolveSyncConflict(userId, q.operationId, 'keep_local'); await loadAll(); }} className="h-7 px-2.5 rounded bg-[#1D5FA7] text-white">Keep local</button>
                      <button type="button" onClick={async () => { await resolveSyncConflict(userId, q.operationId, 'keep_server'); await loadAll(); }} className="h-7 px-2.5 rounded border">Keep server</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </PortalShell>
  );
}
