import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  UserCheck,
  ShieldCheck,
  Building2,
  ClipboardList,
  BookOpen,
  ListChecks,
  Layers,
  Scale,
  ClipboardCheck,
  Send,
  FileCheck2,
  Award,
  BarChart3,
  ScrollText,
  Bell,
  RefreshCw,
  Settings,
  Download,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { PortalShell, type PortalNavItem } from '../../components/PortalShell';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import { downloadPdfReport, fetchBackendHealth, type BackendHealth } from '../../services/api';
import type {
  Assessment,
  AssessmentAgency,
  AssessorAssignment,
  AuditLogRecord,
  AwardingBody,
  CandidateEvidenceFile,
  CertificateRecord,
  ExperienceRecord,
  ExtendedFrameworkCompetency,
  ExtendedProfile,
  ExtendedQualificationFramework,
  NotificationRecord,
  ReferralRecord,
  SyncRecordRow,
} from '../../types/platform';
import { AdminInstitutionsSection, AdminUsersSection } from './AdminUsersAndInstitutions';
import { AdminQualificationsSection } from './AdminQualificationsAndFrameworks';
import { AdminOperationsAndCertificates } from './AdminOperationsAndCertificates';

export function AdminPortal() {
  const { user, profile } = useAuth();
  const adminId = user?.id || profile?.id || '';

  const [section, setSection] = useState('dashboard');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [profiles, setProfiles] = useState<ExtendedProfile[]>([]);
  const [assignments, setAssignments] = useState<AssessorAssignment[]>([]);
  const [awardingBodies, setAwardingBodies] = useState<AwardingBody[]>([]);
  const [agencies, setAgencies] = useState<AssessmentAgency[]>([]);
  const [frameworks, setFrameworks] = useState<ExtendedQualificationFramework[]>([]);
  const [competencies, setCompetencies] = useState<ExtendedFrameworkCompetency[]>([]);
  const [experiences, setExperiences] = useState<ExperienceRecord[]>([]);
  const [evidenceFiles, setEvidenceFiles] = useState<CandidateEvidenceFile[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [syncRecords, setSyncRecords] = useState<SyncRecordRow[]>([]);
  const [health, setHealth] = useState<BackendHealth | null>(null);

  // Configurable MiniLM matching thresholds
  const [potentialMin, setPotentialMin] = useState(0.58);
  const [partialMin, setPartialMin] = useState(0.38);
  const [kwBoostMax, setKwBoostMax] = useState(0.12);

  // Notification broadcast form
  const [notifUser, setNotifUser] = useState('');
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMsg, setNotifMsg] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [
        { data: profs },
        { data: assigns },
        { data: abs },
        { data: aas },
        { data: fws },
        { data: comps },
        { data: exps },
        { data: docs },
        { data: assess },
        { data: refs },
        { data: certs },
        { data: audits },
        { data: notifs },
        { data: syncs },
        { data: threshRow },
        h,
      ] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
        supabase.from('assessor_assignments').select('*').order('created_at', { ascending: false }),
        supabase.from('awarding_bodies').select('*').order('name'),
        supabase.from('assessment_agencies').select('*').order('name'),
        supabase.from('qualification_frameworks').select('*').order('title'),
        supabase.from('framework_competencies').select('*').order('sort_order'),
        supabase.from('experiences').select('*').order('created_at', { ascending: false }),
        supabase.from('candidate_evidence_files').select('*').order('uploaded_at', { ascending: false }),
        supabase.from('assessments').select('*').order('updated_at', { ascending: false }),
        supabase.from('referrals').select('*').order('referral_date', { ascending: false }),
        supabase.from('certificates').select('*').order('created_at', { ascending: false }),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100),
        supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50),
        supabase.from('sync_records').select('*').order('updated_at', { ascending: false }).limit(50),
        supabase.from('system_settings').select('*').eq('key', 'matching_thresholds').maybeSingle(),
        fetchBackendHealth(),
      ]);

      setProfiles((profs || []) as ExtendedProfile[]);
      setAssignments((assigns || []) as AssessorAssignment[]);
      setAwardingBodies((abs || []) as AwardingBody[]);
      setAgencies((aas || []) as AssessmentAgency[]);
      setFrameworks((fws || []) as ExtendedQualificationFramework[]);
      setCompetencies((comps || []) as ExtendedFrameworkCompetency[]);
      setExperiences((exps || []) as ExperienceRecord[]);
      setEvidenceFiles((docs || []) as CandidateEvidenceFile[]);
      setAssessments((assess || []) as Assessment[]);
      setReferrals((refs || []) as ReferralRecord[]);
      setCertificates((certs || []) as CertificateRecord[]);
      setAuditLogs((audits || []) as AuditLogRecord[]);
      setNotifications((notifs || []) as NotificationRecord[]);
      setSyncRecords((syncs || []) as SyncRecordRow[]);
      setHealth(h);

      if (threshRow?.value) {
        setPotentialMin(Number(threshRow.value.potential_match_min ?? 0.58));
        setPartialMin(Number(threshRow.value.partial_match_min ?? 0.38));
        setKwBoostMax(Number(threshRow.value.keyword_boost_max ?? 0.12));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const navItems: PortalNavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Overview' },
    { id: 'users', label: 'User Management', icon: Users, group: 'Accounts' },
    { id: 'candidates', label: 'Candidate Management', icon: UserCheck, group: 'Accounts' },
    { id: 'assessors', label: 'Assessor Management', icon: ShieldCheck, group: 'Accounts' },
    { id: 'ab', label: 'Awarding Body Management', icon: Building2, group: 'Institutions' },
    { id: 'aa', label: 'Assessment Agency Management', icon: ClipboardList, group: 'Institutions' },
    { id: 'repository', label: 'Qualification Repository', icon: BookOpen, group: 'Qualifications' },
    { id: 'requirements', label: 'Qualification Requirements', icon: ListChecks, group: 'Qualifications' },
    { id: 'frameworks', label: 'Assessment Framework Management', icon: Layers, group: 'Qualifications' },
    { id: 'rubrics', label: 'Rubric Management', icon: Scale, group: 'Qualifications' },
    { id: 'assessments', label: 'Assessment Management', icon: ClipboardCheck, group: 'Operations' },
    { id: 'referrals', label: 'Referral Management', icon: Send, group: 'Operations' },
    { id: 'outcomes', label: 'Assessment Outcome Management', icon: FileCheck2, group: 'Operations' },
    { id: 'certificates', label: 'Certificate Management', icon: Award, group: 'Operations' },
    { id: 'reports', label: 'Reports and Analytics', icon: BarChart3, group: 'Governance' },
    { id: 'audit', label: 'Audit Logs', icon: ScrollText, group: 'Governance' },
    { id: 'notifications', label: 'Notifications Management', icon: Bell, group: 'Governance' },
    { id: 'sync', label: 'Offline Synchronisation', icon: RefreshCw, group: 'Governance' },
    { id: 'settings', label: 'System Settings', icon: Settings, group: 'Governance' },
  ];

  const activeNav = navItems.find((n) => n.id === section) || navItems[0];

  const handleSaveThresholds = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from('system_settings').upsert({
      key: 'matching_thresholds',
      value: {
        potential_match_min: Number(potentialMin),
        partial_match_min: Number(partialMin),
        keyword_boost_max: Number(kwBoostMax),
        engine_version: '1.0.0',
        note: 'Configurable semantic similarity thresholds — not an official NSQF threshold.',
      },
      updated_by: adminId,
      updated_at: new Date().toISOString(),
    });
    if (error) setBanner({ type: 'error', text: error.message });
    else {
      await supabase.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'admin',
        action: 'matching_thresholds_updated',
        entity_type: 'system_settings',
        summary: `Updated MiniLM matching thresholds (potential >= ${potentialMin}, partial >= ${partialMin})`,
      });
      setBanner({ type: 'success', text: 'Matching engine thresholds saved.' });
      await loadAll();
    }
  };

  const handleSendNotif = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifUser || !notifTitle.trim() || !notifMsg.trim()) return;
    const { error } = await supabase.from('notifications').insert({
      user_id: notifUser,
      category: 'system',
      title: notifTitle.trim(),
      message: notifMsg.trim(),
      created_by: adminId,
    });
    if (error) setBanner({ type: 'error', text: error.message });
    else {
      setNotifTitle('');
      setNotifMsg('');
      setBanner({ type: 'success', text: 'Notification sent.' });
      await loadAll();
    }
  };

  return (
    <PortalShell
      portalTitle="Platform Administrator Console"
      roleLabel="Admin"
      navItems={navItems}
      activeId={section}
      onSelect={(id) => {
        setSection(id);
        setBanner(null);
      }}
      pageTitle={activeNav.label}
      pageSubtitle="Coordinate RPL users, institutional references, qualification frameworks, referrals, certificates, and audit trails."
    >
      {banner && (
        <div className={`mb-5 p-3.5 rounded-[10px] border text-[13px] flex items-center gap-2 ${banner.type === 'success' ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]' : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'}`}>
          {banner.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} /> : <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />}
          <span>{banner.text}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 text-[14px] text-[#475569]">
          Loading platform metrics from Supabase...
        </div>
      ) : section === 'dashboard' ? (
        <div className="space-y-6">
          {/* 11 Real Supabase Statistics */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {[
              ['Total Candidates', profiles.filter((p) => p.role === 'candidate').length],
              ['Registered Assessors', profiles.filter((p) => p.role === 'assessor').length],
              ['Active Qualifications', frameworks.filter((f) => f.is_active).length],
              ['Awarding Body Records', awardingBodies.length],
              ['Assessment Agency Records', agencies.length],
              ['Experience Submissions', experiences.length],
              ['Pending Evidence Reviews', evidenceFiles.filter((d) => d.verification_status !== 'verified').length],
              ['Active Assessments', assessments.filter((a) => !a.signed_off).length],
              ['Submitted Outcomes', assessments.filter((a) => a.signed_off).length],
              ['Pending Referrals', referrals.filter((r) => !['certified_by_ab', 'not_certified', 'closed'].includes(r.status)).length],
              ['Certificates Recorded', certificates.length],
            ].map(([label, val]) => (
              <div key={label as string} className="bg-white rounded-[12px] border border-[#111827]/10 p-4">
                <div className="text-[12px] text-[#64748B]">{label}</div>
                <div className="text-[26px] font-medium text-[#111827] tabular-nums mt-1">{val}</div>
              </div>
            ))}
          </div>

          {/* Live AI & Backend Health Status */}
          <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-2 text-[13px]">
            <div className="text-[15px] font-medium text-[#111827]">Live AI Pipeline &amp; Backend Status</div>
            {health ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div className="p-3 rounded-[8px] bg-[#F4F6F9]">
                  <div className="text-[11px] text-[#64748B]">Ollama Local LLM</div>
                  <div className="font-mono font-medium text-[#0B2545]">{health.configuredModel}</div>
                  <div className={`text-[12px] ${health.modelAvailable ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                    {health.modelAvailable ? 'Reachable & ready' : 'Unavailable locally'}
                  </div>
                </div>
                <div className="p-3 rounded-[8px] bg-[#F4F6F9]">
                  <div className="text-[11px] text-[#64748B]">Hugging Face Semantic Embeddings</div>
                  <div className="font-mono font-medium text-[#0B2545] text-[12px]">{health.minilm.model_name}</div>
                  <div className="text-[12px] text-[#15803D]">ONNX Runtime ({health.minilm.dimensions}-d)</div>
                </div>
                <div className="p-3 rounded-[8px] bg-[#F4F6F9]">
                  <div className="text-[11px] text-[#64748B]">Database Platform</div>
                  <div className="font-medium text-[#0B2545]">Supabase PostgreSQL + RLS</div>
                  <div className="text-[12px] text-[#15803D]">Connected (Single Source of Truth)</div>
                </div>
              </div>
            ) : (
              <div className="text-[12px] text-[#92400E]">FastAPI backend not reachable on port 8000. Run <code className="font-mono">npm run backend</code>.</div>
            )}
          </div>
        </div>
      ) : section === 'users' || section === 'candidates' || section === 'assessors' ? (
        <AdminUsersSection
          adminId={adminId}
          mode={section}
          profiles={profiles}
          assignments={assignments}
          onReload={loadAll}
          onBanner={setBanner}
        />
      ) : section === 'ab' || section === 'aa' ? (
        <AdminInstitutionsSection
          adminId={adminId}
          mode={section}
          awardingBodies={awardingBodies}
          agencies={agencies}
          onReload={loadAll}
          onBanner={setBanner}
        />
      ) : section === 'repository' || section === 'requirements' || section === 'frameworks' || section === 'rubrics' ? (
        <AdminQualificationsSection
          adminId={adminId}
          mode={section}
          frameworks={frameworks}
          competencies={competencies}
          awardingBodies={awardingBodies}
          onReload={loadAll}
          onBanner={setBanner}
        />
      ) : section === 'assessments' || section === 'referrals' || section === 'outcomes' || section === 'certificates' ? (
        <AdminOperationsAndCertificates
          adminId={adminId}
          mode={section}
          profiles={profiles}
          frameworks={frameworks}
          awardingBodies={awardingBodies}
          agencies={agencies}
          assessments={assessments}
          referrals={referrals}
          certificates={certificates}
          onReload={loadAll}
          onBanner={setBanner}
        />
      ) : section === 'reports' ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4">
          <h2 className="text-[16px] font-medium text-[#111827]">Platform Reports &amp; Analytics (PDF)</h2>
          <p className="text-[13px] text-[#475569]">Download real-time institutional PDF reports compiled directly from Supabase records.</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => downloadPdfReport('admin-analytics')} className="h-10 px-4 rounded-[8px] bg-[#0B2545] text-white text-[13px] font-medium inline-flex items-center gap-1.5">
              <Download className="w-4 h-4" strokeWidth={1.5} />
              <span>Download Administrator Analytics PDF</span>
            </button>
            <button type="button" onClick={() => downloadPdfReport('assessment-summary')} className="h-10 px-4 rounded-[8px] border border-[#111827]/15 bg-white text-[13px] font-medium inline-flex items-center gap-1.5">
              <Download className="w-4 h-4" strokeWidth={1.5} />
              <span>Assessment Summary PDF</span>
            </button>
            <button type="button" onClick={() => downloadPdfReport('referral-report')} className="h-10 px-4 rounded-[8px] border border-[#111827]/15 bg-white text-[13px] font-medium inline-flex items-center gap-1.5">
              <Download className="w-4 h-4" strokeWidth={1.5} />
              <span>Referral Report PDF</span>
            </button>
          </div>
        </div>
      ) : section === 'audit' ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 overflow-hidden">
          <div className="px-5 py-4 border-b border-[#111827]/10 text-[15px] font-medium text-[#111827]">
            Platform Audit Logs ({auditLogs.length})
          </div>
          <div className="divide-y divide-[#111827]/10 text-[12px]">
            {auditLogs.length === 0 ? (
              <div className="p-6 text-[#475569]">No audit logs recorded yet.</div>
            ) : (
              auditLogs.map((l) => (
                <div key={l.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-[#1D5FA7] mr-2">[{l.actor_role}] {l.action}</span>
                    <span className="text-[#111827]">{l.summary}</span>
                  </div>
                  <span className="font-mono text-[#64748B]">{new Date(l.created_at).toLocaleString()}</span>
                </div>
              ))
            )}
          </div>
        </div>
      ) : section === 'notifications' ? (
        <div className="space-y-5">
          <form onSubmit={handleSendNotif} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
            <div className="text-[15px] font-medium text-[#111827]">Send User Notification</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select required value={notifUser} onChange={(e) => setNotifUser(e.target.value)} className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
                <option value="">Select recipient...</option>
                {profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email} ({p.role})</option>)}
              </select>
              <input type="text" required value={notifTitle} onChange={(e) => setNotifTitle(e.target.value)} placeholder="Notification title *" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            </div>
            <textarea rows={2} required value={notifMsg} onChange={(e) => setNotifMsg(e.target.value)} placeholder="Message body *" className="w-full p-2.5 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <button type="submit" className="h-9 px-4 rounded-[8px] bg-[#1D5FA7] text-white text-[13px] font-medium">Send Notification</button>
          </form>
          <div className="bg-white rounded-[12px] border border-[#111827]/10 divide-y divide-[#111827]/10 text-[13px]">
            {notifications.map((n) => (
              <div key={n.id} className="px-5 py-3">
                <div className="font-medium text-[#111827]">{n.title}</div>
                <div className="text-[12px] text-[#475569]">{n.message}</div>
              </div>
            ))}
          </div>
        </div>
      ) : section === 'sync' ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 overflow-hidden">
          <div className="px-5 py-4 border-b border-[#111827]/10 text-[15px] font-medium text-[#111827]">
            Offline Synchronisation &amp; Conflict Log ({syncRecords.length})
          </div>
          {syncRecords.length === 0 ? (
            <div className="p-6 text-[13px] text-[#475569]">No offline sync records logged yet.</div>
          ) : (
            <div className="divide-y divide-[#111827]/10 text-[12px]">
              {syncRecords.map((s) => (
                <div key={s.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-[#0B2545]">{s.entity_type}</span> · op: <span className="font-mono text-[#64748B]">{s.operation_id.slice(0, 12)}</span> · v{s.local_version}→v{s.server_version}
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[11px] font-medium ${s.status === 'synced' ? 'bg-[#F0FDF4] text-[#15803D]' : 'bg-[#FEF2F2] text-[#B91C1C]'}`}>{s.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleSaveThresholds} className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-4">
          <div>
            <h2 className="text-[16px] font-medium text-[#111827]">System Settings — Matching Engine Thresholds</h2>
            <p className="text-[13px] text-[#475569] mt-0.5">
              Configure semantic similarity cutoffs for the Python + MiniLM Matching Engine. These are configurable prototype parameters — never presented as official NSQF thresholds.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-[13px] font-medium text-[#111827] mb-1">Potential Match Minimum (0–1)</label>
              <input type="number" step="0.02" min={0.2} max={0.95} value={potentialMin} onChange={(e) => setPotentialMin(Number(e.target.value))} className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[14px] font-mono" />
            </div>
            <div>
              <label className="block text-[13px] font-medium text-[#111827] mb-1">Partial Match Minimum (0–1)</label>
              <input type="number" step="0.02" min={0.1} max={0.85} value={partialMin} onChange={(e) => setPartialMin(Number(e.target.value))} className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[14px] font-mono" />
            </div>
            <div>
              <label className="block text-[13px] font-medium text-[#111827] mb-1">Max Keyword Alignment Boost (0–0.25)</label>
              <input type="number" step="0.01" min={0} max={0.25} value={kwBoostMax} onChange={(e) => setKwBoostMax(Number(e.target.value))} className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[14px] font-mono" />
            </div>
          </div>
          <button type="submit" className="h-10 px-5 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] text-white text-[14px] font-medium">
            Save Matching Settings
          </button>
        </form>
      )}
    </PortalShell>
  );
}
