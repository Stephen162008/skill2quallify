import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  Building2,
  ClipboardList,
  ClipboardCheck,
  Award,
  BookOpen,
  ScrollText,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { PortalShell, type PortalNavItem } from '../../components/PortalShell';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import { fetchBackendHealth, type BackendHealth } from '../../services/api';
import type {
  AbAaAssociation,
  Assessment,
  AssessmentAgency,
  AssessorAgencyAssociation,
  AssessorAssignment,
  AuditLogRecord,
  AwardingBody,
  CandidateProfile,
  CertificationTrackingRecord,
  ExperienceRecord,
  ExtendedFrameworkCompetency,
  ExtendedProfile,
  ExtendedQualificationFramework,
  FrameworkVersionRecord,
} from '../../types/platform';
import { AdminCandidatesTab, type CandidateFilterKey } from './AdminCandidatesTab';
import { AdminAssessorsTab, type AssessorFilterKey } from './AdminAssessorsTab';
import {
  AdminAssessmentsTab,
  AdminQualificationsTab,
  type AssessmentFilterKey,
} from './AdminAssessmentsAndQualsTab';
import {
  AdminAuditAndSettingsTab,
  type AssessmentAuditRow,
} from './AdminAuditAndSettingsTab';
import {
  AdminAssessmentAgenciesTab,
  AdminAwardingBodiesTab,
} from './AdminAwardingBodiesAndAgenciesTab';
import { AdminCertificationTrackingTab } from './AdminCertificationTrackingTab';

type AdminSectionId =
  | 'dashboard'
  | 'candidates'
  | 'assessors'
  | 'awarding-bodies'
  | 'assessment-agencies'
  | 'assessments'
  | 'certifications'
  | 'qualifications'
  | 'audit';

const SECTION_META: Record<AdminSectionId, { label: string; subtitle: string }> = {
  dashboard: {
    label: 'Dashboard',
    subtitle: 'Monitor candidate submissions, assessor approvals, AB/AA governance, and certification coordination.',
  },
  candidates: {
    label: 'Candidates',
    subtitle: 'Review candidate submissions and assign or reassign an approved assessor.',
  },
  assessors: {
    label: 'Assessors',
    subtitle: 'Review assessor credentials, associate Assessment Agencies, and monitor workloads.',
  },
  'awarding-bodies': {
    label: 'Awarding Bodies',
    subtitle: 'Register, verify, and manage Awarding Body organisations, MoUs, and recognition records.',
  },
  'assessment-agencies': {
    label: 'Assessment Agencies',
    subtitle: 'Register, verify, and manage Assessment Agencies, capacities, and Awarding Body associations.',
  },
  assessments: {
    label: 'Assessments',
    subtitle: 'Monitor ongoing and completed assessments. Assessor scores and sign-offs are read-only here.',
  },
  certifications: {
    label: 'Certification Tracking',
    subtitle: 'Coordinate external Awarding Body submissions and record confirmed certification outcomes.',
  },
  qualifications: {
    label: 'Qualifications & Criteria',
    subtitle: 'Manage qualification frameworks, Awarding Body mappings, criteria, rubrics, and version snapshots.',
  },
  audit: {
    label: 'Audit & Settings',
    subtitle: 'Inspect append-only audit records, check live service status, and adjust technical matching settings.',
  },
};

function resolveSectionFromPath(pathname: string): {
  section: AdminSectionId;
  needsRedirect: boolean;
} {
  const trimmed = pathname.replace(/^\/admin\/?/, '').replace(/\/+$/, '').toLowerCase();
  if (!trimmed || trimmed === 'dashboard') {
    return { section: 'dashboard', needsRedirect: trimmed === 'dashboard' };
  }
  if (trimmed === 'candidates') return { section: 'candidates', needsRedirect: false };
  if (trimmed === 'assessors') return { section: 'assessors', needsRedirect: false };
  if (trimmed === 'awarding-bodies' || trimmed === 'ab') {
    return { section: 'awarding-bodies', needsRedirect: trimmed === 'ab' };
  }
  if (trimmed === 'assessment-agencies' || trimmed === 'aa') {
    return { section: 'assessment-agencies', needsRedirect: trimmed === 'aa' };
  }
  if (trimmed === 'assessments') return { section: 'assessments', needsRedirect: false };
  if (trimmed === 'certifications' || trimmed === 'certificates') {
    return { section: 'certifications', needsRedirect: trimmed === 'certificates' };
  }
  if (trimmed === 'qualifications') return { section: 'qualifications', needsRedirect: false };
  if (trimmed === 'audit') return { section: 'audit', needsRedirect: false };

  if (trimmed === 'users') return { section: 'candidates', needsRedirect: true };
  if (['repository', 'requirements', 'frameworks', 'rubrics'].includes(trimmed)) {
    return { section: 'qualifications', needsRedirect: true };
  }
  if (['settings', 'reports', 'sync'].includes(trimmed)) {
    return { section: 'audit', needsRedirect: true };
  }
  return { section: 'dashboard', needsRedirect: true };
}

export function AdminPortal() {
  const { user, profile } = useAuth();
  const adminId = user?.id || profile?.id || '';
  const location = useLocation();
  const navigate = useNavigate();

  const resolved = resolveSectionFromPath(location.pathname);
  const section = resolved.section;

  useEffect(() => {
    if (resolved.needsRedirect) {
      navigate(resolved.section === 'dashboard' ? '/admin' : `/admin/${resolved.section}`, {
        replace: true,
      });
    }
  }, [resolved.needsRedirect, resolved.section, navigate]);

  const [candidateFilter, setCandidateFilter] = useState<CandidateFilterKey>('all');
  const [assessorFilter, setAssessorFilter] = useState<AssessorFilterKey>('all');
  const [assessmentFilter, setAssessmentFilter] = useState<AssessmentFilterKey>('all');
  const [filterNonce, setFilterNonce] = useState(0);

  const [loading, setLoading] = useState(true);
  const hasLoadedRef = useRef(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [profiles, setProfiles] = useState<ExtendedProfile[]>([]);
  const [candidateProfiles, setCandidateProfiles] = useState<CandidateProfile[]>([]);
  const [assignments, setAssignments] = useState<AssessorAssignment[]>([]);
  const [experiences, setExperiences] = useState<ExperienceRecord[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [frameworks, setFrameworks] = useState<ExtendedQualificationFramework[]>([]);
  const [competencies, setCompetencies] = useState<ExtendedFrameworkCompetency[]>([]);
  const [frameworkVersions, setFrameworkVersions] = useState<FrameworkVersionRecord[]>([]);
  const [awardingBodies, setAwardingBodies] = useState<AwardingBody[]>([]);
  const [agencies, setAgencies] = useState<AssessmentAgency[]>([]);
  const [abAaAssociations, setAbAaAssociations] = useState<AbAaAssociation[]>([]);
  const [assessorAgencyAssociations, setAssessorAgencyAssociations] = useState<AssessorAgencyAssociation[]>([]);
  const [certTrackings, setCertTrackings] = useState<CertificationTrackingRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [assessmentAuditLogs, setAssessmentAuditLogs] = useState<AssessmentAuditRow[]>([]);
  const [health, setHealth] = useState<BackendHealth | null>(null);

  const [potentialMin, setPotentialMin] = useState(0.58);
  const [partialMin, setPartialMin] = useState(0.38);
  const [kwBoostMax, setKwBoostMax] = useState(0.12);

  const goToSection = useCallback(
    (
      next: AdminSectionId,
      opts?: {
        candidateFilter?: CandidateFilterKey;
        assessorFilter?: AssessorFilterKey;
        assessmentFilter?: AssessmentFilterKey;
      }
    ) => {
      if (opts?.candidateFilter) setCandidateFilter(opts.candidateFilter);
      if (opts?.assessorFilter) setAssessorFilter(opts.assessorFilter);
      if (opts?.assessmentFilter) setAssessmentFilter(opts.assessmentFilter);
      if (opts) setFilterNonce((n) => n + 1);
      setBanner(null);
      navigate(next === 'dashboard' ? '/admin' : `/admin/${next}`);
    },
    [navigate]
  );

  const loadAll = useCallback(async () => {
    if (!hasLoadedRef.current) setLoading(true);
    setLoadError(null);
    try {
      // Phase 1: Core workflow tables
      const [profsRes, cpRes, assignsRes, expsRes, assessRes, fwsRes] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
        supabase.from('candidate_profiles').select('*'),
        supabase.from('assessor_assignments').select('*').order('created_at', { ascending: false }),
        supabase.from('experiences').select('*').order('created_at', { ascending: false }),
        supabase.from('assessments').select('*').order('updated_at', { ascending: false }),
        supabase.from('qualification_frameworks').select('*').order('title'),
      ]);

      const firstErr = profsRes.error || assignsRes.error || assessRes.error || fwsRes.error;
      if (firstErr) setLoadError(firstErr.message);

      setProfiles((profsRes.data || []) as ExtendedProfile[]);
      setCandidateProfiles((cpRes.data || []) as CandidateProfile[]);
      setAssignments((assignsRes.data || []) as AssessorAssignment[]);
      setExperiences((expsRes.data || []) as ExperienceRecord[]);
      setAssessments((assessRes.data || []) as Assessment[]);
      setFrameworks((fwsRes.data || []) as ExtendedQualificationFramework[]);
      hasLoadedRef.current = true;
      setLoading(false);

      // Phase 2: Organisational governance, certification tracking, audit logs & criteria (non-blocking)
      void Promise.all([
        supabase.from('framework_competencies').select('*').order('sort_order'),
        supabase.from('framework_versions').select('*').order('created_at', { ascending: false }),
        supabase.from('awarding_bodies').select('*').order('name'),
        supabase.from('assessment_agencies').select('*').order('name'),
        supabase.from('ab_aa_associations').select('*').order('created_at', { ascending: false }),
        supabase.from('assessor_agency_associations').select('*').order('created_at', { ascending: false }),
        supabase.from('certification_tracking').select('*').order('updated_at', { ascending: false }),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(150),
        supabase.from('assessment_audit_logs').select('*').order('created_at', { ascending: false }).limit(80),
        supabase.from('system_settings').select('*').eq('key', 'matching_thresholds').maybeSingle(),
      ]).then(
        ([
          compsRes,
          versRes,
          absRes,
          aasRes,
          abAaRes,
          asrAaRes,
          certsRes,
          auditsRes,
          asmtAuditsRes,
          threshRes,
        ]) => {
          setCompetencies((compsRes.data || []) as ExtendedFrameworkCompetency[]);
          setFrameworkVersions((versRes.data || []) as FrameworkVersionRecord[]);
          setAwardingBodies((absRes.data || []) as AwardingBody[]);
          setAgencies((aasRes.data || []) as AssessmentAgency[]);
          setAbAaAssociations((abAaRes.data || []) as AbAaAssociation[]);
          setAssessorAgencyAssociations((asrAaRes.data || []) as AssessorAgencyAssociation[]);
          setCertTrackings((certsRes.data || []) as CertificationTrackingRecord[]);
          setAuditLogs((auditsRes.data || []) as AuditLogRecord[]);
          setAssessmentAuditLogs((asmtAuditsRes.data || []) as AssessmentAuditRow[]);
          if (threshRes.data?.value) {
            setPotentialMin(Number(threshRes.data.value.potential_match_min ?? 0.58));
            setPartialMin(Number(threshRes.data.value.partial_match_min ?? 0.38));
            setKwBoostMax(Number(threshRes.data.value.keyword_boost_max ?? 0.12));
          }
        }
      );

      // Phase 3: Local FastAPI/Ollama health check (non-blocking)
      void fetchBackendHealth().then(setHealth);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load admin data from Supabase.');
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleRecheckHealth = useCallback(async () => {
    const h = await fetchBackendHealth();
    setHealth(h);
  }, []);

  const handleSaveThresholds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (partialMin >= potentialMin) {
      setBanner({ type: 'error', text: 'Partial match threshold must be lower than Potential match threshold.' });
      return;
    }
    const { error } = await supabase.from('system_settings').upsert({
      key: 'matching_thresholds',
      value: {
        potential_match_min: Number(potentialMin),
        partial_match_min: Number(partialMin),
        keyword_boost_max: Number(kwBoostMax),
        engine_version: '1.1.0',
        note: 'Configurable semantic similarity thresholds — not an official NSQF threshold.',
      },
      updated_by: adminId,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      setBanner({ type: 'error', text: error.message });
    } else {
      await supabase.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'admin',
        action: 'matching_thresholds_updated',
        entity_type: 'system_settings',
        summary: `Updated MiniLM thresholds (potential >= ${potentialMin}, partial >= ${partialMin})`,
      });
      setBanner({ type: 'success', text: 'Matching thresholds saved and logged.' });
      await loadAll();
    }
  };

  const metrics = useMemo(() => {
    const candidates = profiles.filter((p) => p.role === 'candidate');
    const assignedCandidateIds = new Set(assignments.map((a) => a.candidate_id));
    const awaitingAssignment = candidates.filter((c) => !assignedCandidateIds.has(c.id));

    const pendingAssessors = profiles.filter(
      (p) => p.role === 'assessor' && !p.assessor_approved && p.account_status !== 'disabled'
    );

    const inProgressAssessments = assessments.filter(
      (a) =>
        !a.signed_off &&
        (a.status === 'in_progress' || a.status === 'awaiting_review' || a.status === 'more_evidence_needed')
    );

    const completedAssessments = assessments.filter((a) => a.status === 'completed' || a.signed_off);

    const submittedByUser = new Set(
      experiences.filter((e) => e.status === 'submitted').map((e) => e.user_id)
    );
    const submittedUnassigned = awaitingAssignment.filter((c) => submittedByUser.has(c.id));

    // Organisational & certification live indicators
    const pendingAbs = awardingBodies.filter(
      (a) => (a.org_status || 'pending_verification') === 'pending_verification' || a.org_status === 'under_review'
    ).length;
    const approvedAbs = awardingBodies.filter((a) => a.org_status === 'approved').length;
    const pendingAas = agencies.filter(
      (a) => (a.org_status || 'pending_verification') === 'pending_verification' || a.org_status === 'under_review'
    ).length;
    const approvedAas = agencies.filter((a) => a.org_status === 'approved').length;
    const activeAssessorLinks = assessorAgencyAssociations.filter(
      (a) => a.association_status === 'active'
    ).length;
    const agencyCoordinatedAssessments = assessments.filter((a) =>
      Boolean((a as Assessment & { assessment_agency_id?: string | null }).assessment_agency_id)
    ).length;
    const certsAwaitingExternal = certTrackings.filter((c) =>
      ['ready_for_submission', 'submitted_to_ab', 'under_ab_review', 'additional_info_requested'].includes(
        c.processing_status
      )
    ).length;
    const certsDecided = certTrackings.filter((c) =>
      ['certification_approved', 'certification_not_approved', 'certificate_issued'].includes(
        c.processing_status
      )
    ).length;

    return {
      awaitingAssignment,
      pendingAssessors,
      inProgressAssessments,
      completedAssessments,
      submittedUnassigned,
      pendingAbs,
      approvedAbs,
      pendingAas,
      approvedAas,
      activeAssessorLinks,
      agencyCoordinatedAssessments,
      certsAwaitingExternal,
      certsDecided,
    };
  }, [
    profiles,
    assignments,
    assessments,
    experiences,
    awardingBodies,
    agencies,
    assessorAgencyAssociations,
    certTrackings,
  ]);

  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  const navItems: PortalNavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'candidates', label: 'Candidates', icon: Users, badge: metrics.awaitingAssignment.length || undefined },
    { id: 'assessors', label: 'Assessors', icon: ShieldCheck, badge: metrics.pendingAssessors.length || undefined },
    { id: 'awarding-bodies', label: 'Awarding Bodies', icon: Building2, badge: metrics.pendingAbs || undefined },
    { id: 'assessment-agencies', label: 'Assessment Agencies', icon: ClipboardList, badge: metrics.pendingAas || undefined },
    { id: 'assessments', label: 'Assessments', icon: ClipboardCheck },
    { id: 'certifications', label: 'Certification Tracking', icon: Award, badge: metrics.certsAwaitingExternal || undefined },
    { id: 'qualifications', label: 'Qualifications & Criteria', icon: BookOpen },
    { id: 'audit', label: 'Audit & Settings', icon: ScrollText },
  ];

  const attentionItems = useMemo(() => {
    const items: {
      id: string;
      badge: string;
      badgeCls: string;
      title: string;
      detail: string;
      actionLabel: string;
      onClick: () => void;
    }[] = [];

    for (const asr of metrics.pendingAssessors.slice(0, 3)) {
      items.push({
        id: `asr-${asr.id}`,
        badge: 'Assessor approval',
        badgeCls: 'bg-[#FEF3C7] text-[#92400E]',
        title: asr.full_name || asr.email || 'Pending assessor',
        detail: `${asr.assessor_reg_id ? `Reg: ${asr.assessor_reg_id}` : 'No reg ID'} · ${asr.assessor_sector || 'Sector unspecified'}`,
        actionLabel: 'Review',
        onClick: () => goToSection('assessors', { assessorFilter: 'pending' }),
      });
    }

    for (const cand of metrics.submittedUnassigned.slice(0, 3)) {
      items.push({
        id: `cand-${cand.id}`,
        badge: 'Needs assessor',
        badgeCls: 'bg-[#EFF6FF] text-[#1D4ED8]',
        title: cand.full_name || cand.email || 'Candidate',
        detail: 'Experience submitted — awaiting assessor assignment',
        actionLabel: 'Assign',
        onClick: () => goToSection('candidates', { candidateFilter: 'unassigned' }),
      });
    }

    for (const a of metrics.inProgressAssessments.slice(0, 2)) {
      const cand = profileMap.get(a.candidate_id);
      items.push({
        id: `asmt-${a.id}`,
        badge: a.status === 'more_evidence_needed' ? 'More evidence' : 'In progress',
        badgeCls: 'bg-[#F1F5F9] text-[#334155]',
        title: cand?.full_name || cand?.email || 'Assessment',
        detail: `Status: ${a.status.replace(/_/g, ' ')} · awaiting assessor completion`,
        actionLabel: 'Monitor',
        onClick: () => goToSection('assessments', { assessmentFilter: 'in_progress' }),
      });
    }

    return items;
  }, [metrics, profileMap, goToSection]);

  const activeMeta = SECTION_META[section];

  return (
    <PortalShell
      portalTitle="Skill2Qualify Admin"
      roleLabel="Admin"
      navItems={navItems}
      activeId={section}
      onSelect={(id) => goToSection(id as AdminSectionId)}
      pageTitle={activeMeta.label}
      pageSubtitle={activeMeta.subtitle}
    >
      {banner && (
        <div
          className={`mb-5 p-3.5 rounded-[10px] border text-[13px] flex items-center gap-2 ${
            banner.type === 'success'
              ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 text-[14px] text-[#475569]">
          Loading administrator workspace...
        </div>
      ) : loadError ? (
        <div className="bg-[#FEF2F2] rounded-[12px] border border-[#FECACA] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-[13px] text-[#991B1B]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
            <div>
              <div className="font-medium">Unable to load data from Supabase</div>
              <div className="text-[12px] mt-0.5">{loadError}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="h-9 px-3.5 rounded-[8px] bg-white border border-[#FECACA] text-[#991B1B] text-[12px] font-medium inline-flex items-center gap-1.5 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Retry</span>
          </button>
        </div>
      ) : section === 'dashboard' ? (
        <div className="space-y-6">
          {/* 4 Primary RPL Workflow Counts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => goToSection('candidates', { candidateFilter: 'unassigned' })}
              className="text-left bg-white hover:border-[#1D5FA7] rounded-[12px] border border-[#111827]/10 p-5 transition-colors group"
            >
              <div className="text-[12px] font-medium text-[#64748B]">Candidates awaiting assignment</div>
              <div className="text-[28px] font-semibold text-[#111827] mt-1">{metrics.awaitingAssignment.length}</div>
              <div className="mt-2 text-[12px] text-[#1D5FA7] inline-flex items-center gap-1 group-hover:underline">
                <span>View unassigned</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </div>
            </button>

            <button
              type="button"
              onClick={() => goToSection('assessors', { assessorFilter: 'pending' })}
              className="text-left bg-white hover:border-[#1D5FA7] rounded-[12px] border border-[#111827]/10 p-5 transition-colors group"
            >
              <div className="text-[12px] font-medium text-[#64748B]">Pending assessor approvals</div>
              <div className="text-[28px] font-semibold text-[#111827] mt-1">{metrics.pendingAssessors.length}</div>
              <div className="mt-2 text-[12px] text-[#1D5FA7] inline-flex items-center gap-1 group-hover:underline">
                <span>Review pending</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </div>
            </button>

            <button
              type="button"
              onClick={() => goToSection('assessments', { assessmentFilter: 'in_progress' })}
              className="text-left bg-white hover:border-[#1D5FA7] rounded-[12px] border border-[#111827]/10 p-5 transition-colors group"
            >
              <div className="text-[12px] font-medium text-[#64748B]">Assessments in progress</div>
              <div className="text-[28px] font-semibold text-[#111827] mt-1">{metrics.inProgressAssessments.length}</div>
              <div className="mt-2 text-[12px] text-[#1D5FA7] inline-flex items-center gap-1 group-hover:underline">
                <span>Monitor active</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </div>
            </button>

            <button
              type="button"
              onClick={() => goToSection('assessments', { assessmentFilter: 'completed' })}
              className="text-left bg-white hover:border-[#1D5FA7] rounded-[12px] border border-[#111827]/10 p-5 transition-colors group"
            >
              <div className="text-[12px] font-medium text-[#64748B]">Completed assessments</div>
              <div className="text-[28px] font-semibold text-[#111827] mt-1">{metrics.completedAssessments.length}</div>
              <div className="mt-2 text-[12px] text-[#1D5FA7] inline-flex items-center gap-1 group-hover:underline">
                <span>View outcomes</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </div>
            </button>
          </div>

          {/* 10 Live Organisational & Certification Governance Indicators */}
          <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
            <div className="text-[14px] font-medium text-[#111827]">
              Awarding Bodies, Assessment Agencies &amp; External Certification
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {(
                [
                  ['Total Awarding Bodies', awardingBodies.length, 'awarding-bodies'],
                  ['Pending AB registrations', metrics.pendingAbs, 'awarding-bodies'],
                  ['Approved ABs', metrics.approvedAbs, 'awarding-bodies'],
                  ['Total Assessment Agencies', agencies.length, 'assessment-agencies'],
                  ['Pending AA registrations', metrics.pendingAas, 'assessment-agencies'],
                  ['Approved AAs', metrics.approvedAas, 'assessment-agencies'],
                  ['Active assessor associations', metrics.activeAssessorLinks, 'assessors'],
                  ['Agency-coordinated assessments', metrics.agencyCoordinatedAssessments, 'assessments'],
                  ['Certs awaiting AB processing', metrics.certsAwaitingExternal, 'certifications'],
                  ['Certification decisions received', metrics.certsDecided, 'certifications'],
                ] as [string, number, AdminSectionId][]
              ).map(([label, value, target]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => goToSection(target)}
                  className="p-3 rounded-[8px] bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#111827]/10 text-left transition-colors"
                >
                  <div className="text-[11px] text-[#64748B] leading-snug">{label}</div>
                  <div className="text-[20px] font-semibold text-[#0B2545] tabular-nums mt-1">{value}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Needs Attention */}
          <div className="bg-white rounded-[12px] border border-[#111827]/10 overflow-hidden">
            <div className="px-5 py-4 border-b border-[#111827]/10">
              <h2 className="text-[15px] font-medium text-[#111827]">Needs attention</h2>
              <p className="text-[12px] text-[#64748B]">
                Next actions across approvals, candidate assignments, and active assessments.
              </p>
            </div>
            {attentionItems.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-[#64748B]">
                All caught up — no pending assessor approvals or unassigned experience submissions right now.
              </div>
            ) : (
              <div className="divide-y divide-[#111827]/10">
                {attentionItems.map((item) => (
                  <div key={item.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${item.badgeCls}`}>
                          {item.badge}
                        </span>
                        <span className="text-[14px] font-medium text-[#111827]">{item.title}</span>
                      </div>
                      <div className="text-[12px] text-[#64748B]">{item.detail}</div>
                    </div>
                    <button
                      type="button"
                      onClick={item.onClick}
                      className="h-8 px-3 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] font-medium text-[#111827] shrink-0 self-start sm:self-center"
                    >
                      {item.actionLabel}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : section === 'candidates' ? (
        <AdminCandidatesTab
          key={`cand-${filterNonce}`}
          adminId={adminId}
          initialFilter={candidateFilter}
          profiles={profiles}
          candidateProfiles={candidateProfiles}
          experiences={experiences}
          assignments={assignments}
          assessments={assessments}
          onReload={loadAll}
          onBanner={setBanner}
        />
      ) : section === 'assessors' ? (
        <AdminAssessorsTab
          key={`asr-${filterNonce}`}
          adminId={adminId}
          initialFilter={assessorFilter}
          profiles={profiles}
          assignments={assignments}
          agencies={agencies}
          assessorAssociations={assessorAgencyAssociations}
          assessments={assessments}
          onReload={loadAll}
          onBanner={setBanner}
        />
      ) : section === 'awarding-bodies' ? (
        <AdminAwardingBodiesTab
          adminId={adminId}
          awardingBodies={awardingBodies}
          agencies={agencies}
          associations={abAaAssociations}
          frameworks={frameworks}
          certTrackings={certTrackings}
          auditLogs={auditLogs}
          onReload={loadAll}
          onBanner={setBanner}
        />
      ) : section === 'assessment-agencies' ? (
        <AdminAssessmentAgenciesTab
          adminId={adminId}
          agencies={agencies}
          awardingBodies={awardingBodies}
          associations={abAaAssociations}
          assessorAssociations={assessorAgencyAssociations}
          assessments={assessments}
          profiles={profiles}
          auditLogs={auditLogs}
          onReload={loadAll}
          onBanner={setBanner}
        />
      ) : section === 'assessments' ? (
        <AdminAssessmentsTab
          key={`asmt-${filterNonce}`}
          initialFilter={assessmentFilter}
          assessments={assessments}
          profiles={profiles}
          frameworks={frameworks}
          onBanner={setBanner}
        />
      ) : section === 'certifications' ? (
        <AdminCertificationTrackingTab
          adminId={adminId}
          certTrackings={certTrackings}
          assessments={assessments}
          profiles={profiles}
          frameworks={frameworks}
          awardingBodies={awardingBodies}
          agencies={agencies}
          onReload={loadAll}
          onBanner={setBanner}
        />
      ) : section === 'qualifications' ? (
        <AdminQualificationsTab
          adminId={adminId}
          frameworks={frameworks}
          competencies={competencies}
          versions={frameworkVersions}
          assessments={assessments}
          awardingBodies={awardingBodies}
          onReload={loadAll}
          onBanner={setBanner}
        />
      ) : (
        <AdminAuditAndSettingsTab
          adminId={adminId}
          profiles={profiles}
          auditLogs={auditLogs}
          assessmentAuditLogs={assessmentAuditLogs}
          supabaseOk={!loadError}
          supabaseError={loadError}
          health={health}
          potentialMin={potentialMin}
          partialMin={partialMin}
          kwBoostMax={kwBoostMax}
          setPotentialMin={setPotentialMin}
          setPartialMin={setPartialMin}
          setKwBoostMax={setKwBoostMax}
          onSaveThresholds={handleSaveThresholds}
          onRecheckHealth={handleRecheckHealth}
          onBanner={setBanner}
        />
      )}
    </PortalShell>
  );
}
