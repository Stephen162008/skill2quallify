import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  ShieldCheck,
  Link2,
  Users,
  Inbox,
  Calendar,
  UserCheck,
  FileText,
  BarChart3,
  ScrollText,
  CheckCircle2,
  AlertCircle,
  Send,
} from 'lucide-react';
import { PortalShell, type PortalNavItem } from '../../components/PortalShell';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import type {
  AbAaAssociation,
  Assessment,
  AssessmentAgency,
  AssessorAgencyAssociation,
  AuditLogRecord,
  AwardingBody,
  ExtendedProfile,
  ExtendedQualificationFramework,
} from '../../types/platform';

export function AssessmentAgencyPortal() {
  const { user, profile } = useAuth();
  const aaUserId = user?.id || profile?.id || '';
  const aaId = (profile as ExtendedProfile | null)?.assessment_agency_id || null;

  const [section, setSection] = useState('dashboard');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [aaOrg, setAaOrg] = useState<AssessmentAgency | null>(null);
  const [abAssociations, setAbAssociations] = useState<AbAaAssociation[]>([]);
  const [awardingBodies, setAwardingBodies] = useState<AwardingBody[]>([]);
  const [assessorAssocs, setAssessorAssocs] = useState<AssessorAgencyAssociation[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [frameworks, setFrameworks] = useState<ExtendedQualificationFramework[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);

  // AA register assessor association form
  const [newRegRef, setNewRegRef] = useState('');
  const [newSector, setNewSector] = useState('Water Management & Plumbing');
  const [newTrades, setNewTrades] = useState('Plumber');
  const [newNotes, setNewNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [aaRes, abAssocRes, abRes, asrAssocRes, asmtRes, fwRes, auditRes] = await Promise.all([
        aaId
          ? supabase.from('assessment_agencies').select('*').eq('id', aaId).maybeSingle()
          : Promise.resolve({ data: null }),
        aaId
          ? supabase.from('ab_aa_associations').select('*').eq('assessment_agency_id', aaId)
          : Promise.resolve({ data: [] }),
        supabase.from('awarding_bodies').select('*').order('name'),
        aaId
          ? supabase.from('assessor_agency_associations').select('*').eq('assessment_agency_id', aaId)
          : Promise.resolve({ data: [] }),
        supabase.from('assessments').select('*').order('updated_at', { ascending: false }),
        supabase.from('qualification_frameworks').select('*').order('title'),
        supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(80),
      ]);

      setAaOrg((aaRes.data as AssessmentAgency | null) || null);
      setAbAssociations((abAssocRes.data || []) as AbAaAssociation[]);
      setAwardingBodies((abRes.data || []) as AwardingBody[]);
      setAssessorAssocs((asrAssocRes.data || []) as AssessorAgencyAssociation[]);
      setAssessments((asmtRes.data || []) as Assessment[]);
      setFrameworks((fwRes.data || []) as ExtendedQualificationFramework[]);
      setAuditLogs((auditRes.data || []) as AuditLogRecord[]);
    } finally {
      setLoading(false);
    }
  }, [aaId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const abMap = useMemo(() => new Map(awardingBodies.map((a) => [a.id, a])), [awardingBodies]);
  const fwMap = useMemo(() => new Map(frameworks.map((f) => [f.id, f])), [frameworks]);

  const handleForwardToAb = async (asmt: Assessment) => {
    if (!asmt.signed_off) {
      setBanner({ type: 'error', text: 'Only assessor-signed reports can be forwarded to an Awarding Body.' });
      return;
    }
    setBusy(true);
    setBanner(null);
    try {
      const fw = fwMap.get(asmt.framework_id);
      const { error } = await supabase.from('certification_tracking').upsert(
        {
          candidate_id: asmt.candidate_id,
          framework_id: asmt.framework_id,
          awarding_body_id: fw?.awarding_body_id || null,
          assessment_agency_id: aaId,
          assessment_id: asmt.id,
          assessor_signed_off: true,
          submitted_to_ab_at: new Date().toISOString(),
          processing_status: 'submitted_to_ab',
          updated_by: aaUserId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'assessment_id' }
      );
      if (error) throw error;

      await supabase.from('audit_logs').insert({
        actor_id: aaUserId,
        actor_role: 'assessment_agency',
        action: 'aa_report_forwarded_to_ab',
        entity_type: 'assessments',
        entity_id: asmt.id,
        summary: `AA "${aaOrg?.name || 'Agency'}" forwarded signed assessment ${asmt.id.slice(0, 8)} to Awarding Body.`,
      });
      setBanner({ type: 'success', text: 'Signed assessment report forwarded to Awarding Body for certification review.' });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Forwarding failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleLogAssessorProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRegRef.trim()) return;
    setBusy(true);
    setBanner(null);
    try {
      await supabase.from('audit_logs').insert({
        actor_id: aaUserId,
        actor_role: 'assessment_agency',
        action: 'aa_assessor_registration_submitted',
        entity_type: 'assessment_agencies',
        entity_id: aaId || aaUserId,
        summary: `AA proposed assessor Reg ${newRegRef.trim()} (${newSector} / ${newTrades}) for Admin verification. Notes: ${newNotes.trim()}`,
      });
      setNewRegRef('');
      setNewNotes('');
      setBanner({ type: 'success', text: 'Assessor registration request logged for Admin verification.' });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Failed to log assessor request.' });
    } finally {
      setBusy(false);
    }
  };

  const navItems: PortalNavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Overview' },
    { id: 'profile', label: 'Organisation Profile', icon: Building2, group: 'Governance' },
    { id: 'recognition', label: 'Recognition & Authorisation', icon: ShieldCheck, group: 'Governance' },
    { id: 'ab-links', label: 'AB Associations', icon: Link2, group: 'Network' },
    { id: 'assessors', label: 'Assessor Management', icon: Users, group: 'Network' },
    { id: 'requests', label: 'Assessment Requests', icon: Inbox, group: 'Operations' },
    { id: 'scheduling', label: 'Assessment Scheduling', icon: Calendar, group: 'Operations' },
    { id: 'allocation', label: 'Assessor Allocation', icon: UserCheck, group: 'Operations' },
    { id: 'reports', label: 'Assessment Reports', icon: FileText, group: 'Results' },
    { id: 'performance', label: 'Assessment Performance', icon: BarChart3, group: 'Results' },
    { id: 'audit', label: 'Audit History', icon: ScrollText, group: 'Governance' },
  ];

  const activeNav = navItems.find((n) => n.id === section) || navItems[0];

  return (
    <PortalShell
      portalTitle="Assessment Agency Portal"
      roleLabel="Assessment Agency"
      navItems={navItems}
      activeId={section}
      onSelect={(id) => {
        setSection(id);
        setBanner(null);
      }}
      pageTitle={activeNav.label}
      pageSubtitle={`${aaOrg?.name || 'Assessment Agency Workspace'} · Coordinates assessments through approved assessors (does not issue certificates)`}
    >
      <div className="mb-4 px-4 py-2.5 rounded-[10px] bg-[#EFF6FF] border border-[#BFDBFE] text-[12px] text-[#1E3A8A]">
        <strong>Organisational scope:</strong> Assessment Agencies coordinate assessors, scheduling, and forwarding of signed reports to Awarding Bodies. An AA cannot alter assessor scores or issue official AB certificates.
      </div>

      {banner && (
        <div className={`mb-4 p-3 rounded-[10px] border text-[13px] flex items-center gap-2 ${banner.type === 'success' ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]' : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'}`}>
          {banner.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{banner.text}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 text-[13px] text-[#475569]">Loading Assessment Agency workspace...</div>
      ) : section === 'dashboard' || section === 'performance' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            ['Verified AB Associations', abAssociations.filter((a) => a.status === 'active').length],
            ['Associated Assessors', assessorAssocs.filter((a) => a.association_status === 'active').length],
            ['Coordinated Assessments', assessments.length],
            ['Signed Reports Ready for AB', assessments.filter((a) => a.signed_off).length],
          ].map(([label, val]) => (
            <div key={label as string} className="bg-white rounded-[12px] border border-[#111827]/10 p-5">
              <div className="text-[12px] text-[#64748B]">{label}</div>
              <div className="text-[28px] font-semibold text-[#0B2545] mt-1">{val}</div>
            </div>
          ))}
        </div>
      ) : section === 'profile' || section === 'recognition' ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 p-6 space-y-3 text-[13px]">
          <h2 className="text-[15px] font-medium text-[#111827]">{aaOrg?.name || 'Assessment Agency Profile'}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[#475569]">
            <div><strong>Platform Status:</strong> {aaOrg?.org_status || 'pending_verification'}</div>
            <div><strong>Empanelment Reference:</strong> {aaOrg?.empanelment_reference || 'Not specified'}</div>
            <div><strong>Valid Until:</strong> {aaOrg?.empanelment_valid_until || 'Not specified'}</div>
            <div><strong>Capacity:</strong> {aaOrg?.assessment_capacity ?? 10} concurrent assessments</div>
            <div className="sm:col-span-2"><strong>Authorised Sectors:</strong> {(aaOrg?.authorised_sectors || []).join(', ') || 'Not specified'}</div>
          </div>
        </div>
      ) : section === 'ab-links' ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 divide-y divide-[#111827]/10">
          {abAssociations.length === 0 ? (
            <div className="p-6 text-[13px] text-[#64748B]">No verified Awarding Body associations yet.</div>
          ) : (
            abAssociations.map((lnk) => (
              <div key={lnk.id} className="p-4 flex justify-between items-center text-[13px]">
                <div>
                  <div className="font-medium text-[#111827]">{abMap.get(lnk.awarding_body_id)?.name || 'Awarding Body'}</div>
                  <div className="text-[12px] text-[#64748B]">Agreement Ref: {lnk.agreement_reference || '—'} · Valid until: {lnk.valid_until || '—'}</div>
                </div>
                <span className="px-2 py-0.5 rounded bg-[#F0FDF4] text-[#15803D] text-[11px] font-medium capitalize">{lnk.status}</span>
              </div>
            ))
          )}
        </div>
      ) : section === 'assessors' ? (
        <div className="space-y-4">
          <form onSubmit={handleLogAssessorProposal} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
            <div className="text-[14px] font-medium text-[#111827]">Register Assessor Credentials for Admin Verification</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input type="text" required value={newRegRef} onChange={(e) => setNewRegRef(e.target.value)} placeholder="Assessor Reg / Ref ID *" className="h-9 px-3 rounded border border-[#111827]/15 text-[13px]" />
              <input type="text" value={newSector} onChange={(e) => setNewSector(e.target.value)} placeholder="Sector expertise" className="h-9 px-3 rounded border border-[#111827]/15 text-[13px]" />
              <input type="text" value={newTrades} onChange={(e) => setNewTrades(e.target.value)} placeholder="Trade expertise" className="h-9 px-3 rounded border border-[#111827]/15 text-[13px]" />
            </div>
            <input type="text" value={newNotes} onChange={(e) => setNewNotes(e.target.value)} placeholder="Education, technical qualifications & experience notes" className="w-full h-9 px-3 rounded border border-[#111827]/15 text-[13px]" />
            <button type="submit" disabled={busy} className="h-9 px-4 rounded-[8px] bg-[#0B2545] text-white text-[13px] font-medium">
              Submit for Admin Verification
            </button>
          </form>

          <div className="bg-white rounded-[12px] border border-[#111827]/10 divide-y divide-[#111827]/10">
            {assessorAssocs.length === 0 ? (
              <div className="p-6 text-[13px] text-[#64748B]">No assessors currently associated with this agency.</div>
            ) : (
              assessorAssocs.map((a) => (
                <div key={a.id} className="p-4 flex justify-between items-center text-[13px]">
                  <div>
                    <div className="font-medium text-[#111827] font-mono">Reg: {a.assessor_reg_ref || 'Unassigned'}</div>
                    <div className="text-[12px] text-[#64748B]">
                      Trades: {(a.trade_expertise || []).join(', ') || '—'} · Credentials: {a.credential_verified ? 'Verified' : 'Pending'}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-[#EFF6FF] text-[#1D5FA7] text-[11px] font-medium capitalize">{a.association_status}</span>
                </div>
              ))
            )}
          </div>
        </div>
      ) : section === 'requests' || section === 'scheduling' || section === 'allocation' || section === 'reports' ? (
        <div className="bg-white rounded-[12px] border border-[#111827]/10 divide-y divide-[#111827]/10">
          {assessments.length === 0 ? (
            <div className="p-6 text-[13px] text-[#64748B]">No assessments assigned to this agency yet.</div>
          ) : (
            assessments.map((a) => (
              <div key={a.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-[13px]">
                <div>
                  <div className="font-medium text-[#111827]">{fwMap.get(a.framework_id)?.title || 'Assessment'}</div>
                  <div className="text-[12px] text-[#64748B]">
                    ID: {a.id.slice(0, 8)} · Status: {a.status} · Signed off: {a.signed_off ? 'Yes' : 'No'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link to={`/profile/${a.id}`} className="h-8 px-3 rounded-[7px] border border-[#111827]/15 text-[12px] font-medium inline-flex items-center">
                    View Report
                  </Link>
                  {a.signed_off && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleForwardToAb(a)}
                      className="h-8 px-3 rounded-[7px] bg-[#1D5FA7] text-white text-[12px] font-medium inline-flex items-center gap-1"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Forward to AB</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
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
