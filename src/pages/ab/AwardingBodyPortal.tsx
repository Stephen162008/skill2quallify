import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  ShieldCheck,
  BookOpen,
  Link2,
  Inbox,
  FileText,
  CheckCircle2,
  Award,
  ScrollText,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { PortalShell, type PortalNavItem } from '../../components/PortalShell';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import type {
  AbAaAssociation,
  Assessment,
  AssessmentAgency,
  AuditLogRecord,
  AwardingBody,
  CertificationProcessingStatus,
  CertificationTrackingRecord,
  ExtendedProfile,
  ExtendedQualificationFramework,
  PcEvaluation,
} from '../../types/platform';

export function AwardingBodyPortal() {
  const { user, profile } = useAuth();
  const abUserId = user?.id || profile?.id || '';
  const abId = (profile as ExtendedProfile | null)?.awarding_body_id || null;

  const [section, setSection] = useState('dashboard');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [abOrg, setAbOrg] = useState<AwardingBody | null>(null);
  const [qualifications, setQualifications] = useState<ExtendedQualificationFramework[]>([]);
  const [associations, setAssociations] = useState<AbAaAssociation[]>([]);
  const [agencies, setAgencies] = useState<AssessmentAgency[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [pcEvals, setPcEvals] = useState<PcEvaluation[]>([]);
  const [certTrackings, setCertTrackings] = useState<CertificationTrackingRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);

  // Certification decision form state
  const [decisionNotesById, setDecisionNotesById] = useState<Record<string, string>>({});
  const [certRefById, setCertRefById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [abRes, fwRes, assocRes, aaRes, asmtRes, pcRes, certRes, auditRes] = await Promise.all([
        abId
          ? supabase.from('awarding_bodies').select('*').eq('id', abId).maybeSingle()
          : Promise.resolve({ data: null }),
        abId
          ? supabase.from('qualification_frameworks').select('*').eq('awarding_body_id', abId).order('title')
          : supabase.from('qualification_frameworks').select('*').order('title'),
        abId
          ? supabase.from('ab_aa_associations').select('*').eq('awarding_body_id', abId)
          : Promise.resolve({ data: [] }),
        supabase.from('assessment_agencies').select('*').order('name'),
        supabase.from('assessments').select('*').order('updated_at', { ascending: false }),
        supabase.from('pc_evaluations').select('*'),
        abId
          ? supabase.from('certification_tracking').select('*').eq('awarding_body_id', abId).order('updated_at', { ascending: false })
          : supabase.from('certification_tracking').select('*').order('updated_at', { ascending: false }),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(80),
      ]);

      setAbOrg((abRes.data as AwardingBody | null) || null);
      setQualifications((fwRes.data || []) as ExtendedQualificationFramework[]);
      setAssociations((assocRes.data || []) as AbAaAssociation[]);
      setAgencies((aaRes.data || []) as AssessmentAgency[]);
      setAssessments((asmtRes.data || []) as Assessment[]);
      setPcEvals((pcRes.data || []) as PcEvaluation[]);
      setCertTrackings((certRes.data || []) as CertificationTrackingRecord[]);
      setAuditLogs((auditRes.data || []) as AuditLogRecord[]);
    } finally {
      setLoading(false);
    }
  }, [abId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const agencyMap = useMemo(() => new Map(agencies.map((a) => [a.id, a])), [agencies]);
  const fwMap = useMemo(() => new Map(qualifications.map((f) => [f.id, f])), [qualifications]);

  const handleAbDecision = async (
    rec: CertificationTrackingRecord,
    nextStatus: CertificationProcessingStatus
  ) => {
    const notes = (decisionNotesById[rec.id] || '').trim();
    const certRef = (certRefById[rec.id] || rec.certificate_reference || '').trim();
    if (!rec.assessor_signed_off) {
      setBanner({ type: 'error', text: 'Cannot record AB decision before human assessor sign-off.' });
      return;
    }
    if (!notes) {
      setBanner({ type: 'error', text: 'Please enter a decision or clarification reason first.' });
      return;
    }
    if (nextStatus === 'certificate_issued' && !certRef) {
      setBanner({ type: 'error', text: 'Please enter the official certificate reference number.' });
      return;
    }

    setBusyId(rec.id);
    setBanner(null);
    try {
      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('certification_tracking')
        .update({
          processing_status: nextStatus,
          ab_decision_notes: notes,
          ab_decision_received_at: nowIso,
          certificate_reference: certRef,
          certificate_issue_date: nextStatus === 'certificate_issued' ? nowIso.slice(0, 10) : rec.certificate_issue_date,
          updated_by: abUserId,
          updated_at: nowIso,
        })
        .eq('id', rec.id);
      if (error) throw error;

      // Notify candidate of AB decision
      await supabase.from('notifications').insert({
        user_id: rec.candidate_id,
        category: 'certificate',
        title: `Awarding Body Update: ${nextStatus.replace(/_/g, ' ')}`,
        message: `${abOrg?.name || 'Awarding Body'} recorded: ${notes}${certRef ? ` (Ref: ${certRef})` : ''}`,
        created_by: abUserId,
      });

      await supabase.from('audit_logs').insert({
        actor_id: abUserId,
        actor_role: 'awarding_body',
        action: `ab_certification_${nextStatus}`,
        entity_type: 'certification_tracking',
        entity_id: rec.id,
        summary: `AB "${abOrg?.name || 'Awarding Body'}" set certification -> ${nextStatus}. Note: ${notes}`,
      });

      setBanner({ type: 'success', text: `Recorded AB decision: ${nextStatus.replace(/_/g, ' ')}.` });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Failed to record AB decision.' });
    } finally {
      setBusyId(null);
    }
  };

  const navItems: PortalNavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Overview' },
    { id: 'profile', label: 'Organisation Profile', icon: Building2, group: 'Governance' },
    { id: 'recognition', label: 'Recognition & Authorisation', icon: ShieldCheck, group: 'Governance' },
    { id: 'qualifications', label: 'Qualification Management', icon: BookOpen, group: 'Standards' },
    { id: 'associations', label: 'Assessment Agency Associations', icon: Link2, group: 'Network' },
    { id: 'requests', label: 'Assessment Requests', icon: Inbox, group: 'Assessment' },
    { id: 'reports', label: 'Assessment Reports', icon: FileText, group: 'Assessment' },
    {
      id: 'decisions',
      label: 'Certification Decisions',
      icon: CheckCircle2,
      group: 'Certification',
      badge: certTrackings.filter((c) => ['submitted_to_ab', 'under_ab_review', 'ready_for_submission'].includes(c.processing_status)).length || undefined,
    },
    { id: 'certificates', label: 'Issued Certificates', icon: Award, group: 'Certification' },
    { id: 'audit', label: 'Audit History', icon: ScrollText, group: 'Governance' },
  ];

  const activeNav = navItems.find((n) => n.id === section) || navItems[0];

  return (
    <PortalShell
      portalTitle="Awarding Body Portal"
      roleLabel="Awarding Body"
      navItems={navItems}
      activeId={section}
      onSelect={(id) => {
        setSection(id);
        setBanner(null);
      }}
      pageTitle={activeNav.label}
      pageSubtitle={`${abOrg?.name || 'Awarding Body Workspace'} · Official qualification & certification authority`}
    >
      <div className="mb-4 px-4 py-2.5 rounded-[10px] bg-[#FFFBEB] border border-[#FDE68A] text-[12px] text-[#92400E]">
        <strong>DEMONSTRATION / BOUNDARY NOTICE:</strong> Only an authorised Awarding Body may issue official certification decisions. Prototype transactions in this workspace are clearly labelled as simulated until connected to an official AB registry.
      </div>

      {banner && (
        <div className={`mb-4 p-3 rounded-[10px] border text-[13px] flex items-center gap-2 ${banner.type === 'success' ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]' : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'}`}>
          {banner.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{banner.text}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 text-[13px] text-[#475569]">Loading Awarding Body workspace...</div>
      ) : section === 'dashboard' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            ['Authorised Qualifications', qualifications.length],
            ['Active AA Associations', associations.filter((a) => a.status === 'active').length],
            ['Signed-Off Reports', assessments.filter((a) => a.signed_off).length],
            ['Pending Certification Decisions', certTrackings.filter((c) => ['ready_for_submission', 'submitted_to_ab', 'under_ab_review'].includes(c.processing_status)).length],
          ].map(([label, val]) => (
            <div key={label as string} className="bg-white rounded-[12px] border border-[#111827]/10 p-5">
              <div className="text-[12px] text-[#64748B]">{label}</div>
              <div className="text-[28px] font-semibold text-[#0B2545] mt-1">{val}</div>
            </div>
          ))}
        </div>
      ) : section === 'profile' || section === 'recognition' ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-3 text-[13px]">
          <h2 className="text-[15px] font-medium text-[#111827]">{abOrg?.name || 'Awarding Body Profile'}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[#475569]">
            <div><strong>Organisation Type:</strong> {abOrg?.organisation_type || '—'}</div>
            <div><strong>Platform Status:</strong> {abOrg?.org_status || 'pending_verification'}</div>
            <div><strong>Recognition Reference:</strong> {abOrg?.recognition_reference || 'Not specified'}</div>
            <div><strong>Valid Until:</strong> {abOrg?.authorisation_valid_until || 'Not specified'}</div>
            <div><strong>Email:</strong> {abOrg?.contact_email || '—'}</div>
            <div><strong>Website:</strong> {abOrg?.official_website || '—'}</div>
            <div className="sm:col-span-2"><strong>Authorised Sectors:</strong> {(abOrg?.authorised_sectors || []).join(', ') || 'Not specified'}</div>
          </div>
        </div>
      ) : section === 'qualifications' ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 divide-y divide-[#111827]/10">
          {qualifications.length === 0 ? (
            <div className="p-6 text-[13px] text-[#64748B]">No qualifications mapped to this Awarding Body yet.</div>
          ) : (
            qualifications.map((q) => (
              <div key={q.id} className="p-4 flex flex-wrap items-center justify-between gap-2 text-[13px]">
                <div>
                  <div className="font-medium text-[#111827]">{q.title}</div>
                  <div className="text-[12px] text-[#64748B] font-mono">
                    {q.qualification_code || 'Illustrative'} · {q.level_label || 'NSQF N/A'} · v{q.framework_version || '1.0'} · {q.source_status_label}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-[#EFF6FF] text-[#1D5FA7] text-[11px] font-medium">{q.trade}</span>
              </div>
            ))
          )}
        </div>
      ) : section === 'associations' ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 divide-y divide-[#111827]/10">
          {associations.length === 0 ? (
            <div className="p-6 text-[13px] text-[#64748B]">No Assessment Agencies associated yet.</div>
          ) : (
            associations.map((as) => (
              <div key={as.id} className="p-4 flex flex-wrap items-center justify-between gap-2 text-[13px]">
                <div>
                  <div className="font-medium text-[#111827]">{agencyMap.get(as.assessment_agency_id)?.name || 'Assessment Agency'}</div>
                  <div className="text-[12px] text-[#64748B]">Ref: {as.agreement_reference || '—'} · Valid until: {as.valid_until || '—'}</div>
                </div>
                <span className="px-2 py-0.5 rounded bg-[#F0FDF4] text-[#15803D] text-[11px] font-medium capitalize">{as.status}</span>
              </div>
            ))
          )}
        </div>
      ) : section === 'requests' || section === 'reports' ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 divide-y divide-[#111827]/10">
          {assessments.length === 0 ? (
            <div className="p-6 text-[13px] text-[#64748B]">No assessments available for your qualifications yet.</div>
          ) : (
            assessments.map((a) => {
              const myPcs = pcEvals.filter((p) => p.assessment_id === a.id);
              const compCount = myPcs.filter((p) => p.decision === 'competent').length;
              return (
                <div key={a.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-[13px]">
                  <div>
                    <div className="font-medium text-[#111827]">{fwMap.get(a.framework_id)?.title || 'Qualification Assessment'}</div>
                    <div className="text-[12px] text-[#64748B]">
                      Status: {a.status} · Signed off: {a.signed_off ? 'Yes' : 'No'} · PC-level results: {compCount}/{myPcs.length} Competent
                    </div>
                  </div>
                  <Link to={`/profile/${a.id}`} className="h-8 px-3 rounded-[7px] border border-[#111827]/15 text-[12px] font-medium inline-flex items-center gap-1.5 hover:bg-[#F4F6F9]">
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Inspect Report</span>
                  </Link>
                </div>
              );
            })
          )}
        </div>
      ) : section === 'decisions' || section === 'certificates' ? (
        <div className="space-y-3">
          {(section === 'certificates'
            ? certTrackings.filter((c) => ['certification_approved', 'certificate_issued'].includes(c.processing_status))
            : certTrackings
          ).map((rec) => (
            <div key={rec.id} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3 text-[13px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-medium text-[#111827]">{fwMap.get(rec.framework_id)?.title || 'Qualification'}</div>
                  <div className="text-[12px] text-[#64748B]">
                    Assessment {rec.assessment_id.slice(0, 8)} · Assessor signed off: {rec.assessor_signed_off ? 'Yes' : 'No'} · Current: <strong>{rec.processing_status.replace(/_/g, ' ')}</strong>
                  </div>
                </div>
                <Link to={`/profile/${rec.assessment_id}`} className="text-[12px] text-[#1D5FA7] hover:underline">
                  View Competency Profile
                </Link>
              </div>
              {section === 'decisions' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-[#111827]/10">
                  <input
                    type="text"
                    value={decisionNotesById[rec.id] ?? rec.ab_decision_notes ?? ''}
                    onChange={(e) => setDecisionNotesById((p) => ({ ...p, [rec.id]: e.target.value }))}
                    placeholder="AB decision / clarification note *"
                    className="sm:col-span-2 h-9 px-3 rounded border border-[#111827]/15 text-[12px]"
                  />
                  <input
                    type="text"
                    value={certRefById[rec.id] ?? rec.certificate_reference ?? ''}
                    onChange={(e) => setCertRefById((p) => ({ ...p, [rec.id]: e.target.value }))}
                    placeholder="Certificate Ref (when issuing)"
                    className="h-9 px-3 rounded border border-[#111827]/15 text-[12px]"
                  />
                  <div className="sm:col-span-3 flex flex-wrap gap-2">
                    <button type="button" disabled={busyId === rec.id} onClick={() => handleAbDecision(rec, 'additional_info_requested')} className="h-8 px-3 rounded-[6px] border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] text-[12px] font-medium">
                      Request Clarification
                    </button>
                    <button type="button" disabled={busyId === rec.id} onClick={() => handleAbDecision(rec, 'certification_approved')} className="h-8 px-3 rounded-[6px] bg-[#15803D] text-white text-[12px] font-medium">
                      Approve Certification (Simulated Demo)
                    </button>
                    <button type="button" disabled={busyId === rec.id} onClick={() => handleAbDecision(rec, 'certificate_issued')} className="h-8 px-3 rounded-[6px] bg-[#0B2545] text-white text-[12px] font-medium">
                      Record Certificate Issued
                    </button>
                    <button type="button" disabled={busyId === rec.id} onClick={() => handleAbDecision(rec, 'certification_not_approved')} className="h-8 px-3 rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] text-[12px] font-medium">
                      Not Approved
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 divide-y divide-[#111827]/10">
          {auditLogs.map((l) => (
            <div key={l.id} className="px-5 py-3 text-[12px] flex justify-between gap-2">
              <div><span className="font-mono text-[#0B2545] mr-2">{l.action}</span>{l.summary}</div>
              <div className="text-[#64748B] shrink-0">{new Date(l.created_at).toLocaleDateString()}</div>
            </div>
          ))}
        </div>
      )}
    </PortalShell>
  );
}
