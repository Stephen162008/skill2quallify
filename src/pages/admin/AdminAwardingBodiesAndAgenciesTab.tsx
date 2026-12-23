import React, { useMemo, useState } from 'react';
import {
  Building2,
  ClipboardList,
  Plus,
  ShieldAlert,
  Link2,
  FileText,
  Upload,
  CheckCircle2,
  AlertTriangle,
  History,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type {
  AbAaAssociation,
  Assessment,
  AssessmentAgency,
  AssessorAgencyAssociation,
  AuditLogRecord,
  AwardingBody,
  CertificationTrackingRecord,
  ExtendedProfile,
  ExtendedQualificationFramework,
  OrgMouRecord,
  OrgStatus,
  OrgSupportingDoc,
} from '../../types/platform';

const ORG_STATUS_META: Record<OrgStatus, { label: string; cls: string }> = {
  pending_verification: { label: 'Pending verification', cls: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]' },
  under_review: { label: 'Under review', cls: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]' },
  approved: { label: 'Approved', cls: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]' },
  rejected: { label: 'Rejected', cls: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]' },
  suspended: { label: 'Suspended', cls: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]' },
  inactive: { label: 'Inactive', cls: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]' },
};

function isExpired(dateStr: string | null | undefined): boolean {
  if (!dateStr) return false;
  const d = new Date(`${dateStr}T23:59:59`);
  return !Number.isNaN(d.getTime()) && d.getTime() < Date.now();
}

function parseCsvList(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function hasSectorOverlap(a: string[] | undefined, b: string[] | undefined): boolean {
  const setA = new Set((a || []).map((x) => x.trim().toLowerCase()).filter(Boolean));
  const setB = new Set((b || []).map((x) => x.trim().toLowerCase()).filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return true;
  for (const item of setA) {
    if (setB.has(item)) return true;
  }
  return false;
}

export function AdminAwardingBodiesTab({
  adminId,
  awardingBodies,
  agencies,
  associations,
  frameworks,
  certTrackings,
  auditLogs,
  onReload,
  onBanner,
}: {
  adminId: string;
  awardingBodies: AwardingBody[];
  agencies: AssessmentAgency[];
  associations: AbAaAssociation[];
  frameworks: ExtendedQualificationFramework[];
  certTrackings: CertificationTrackingRecord[];
  auditLogs: AuditLogRecord[];
  onReload: () => Promise<void>;
  onBanner: (b: { type: 'success' | 'error'; text: string } | null) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<'all' | OrgStatus>('all');
  const [showCreate, setShowCreate] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Registration form
  const [name, setName] = useState('');
  const [orgType, setOrgType] = useState('Sector Skill Council / Awarding Body');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [website, setWebsite] = useState('');
  const [address, setAddress] = useState('');
  const [recRef, setRecRef] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [sectors, setSectors] = useState('');
  const [trades, setTrades] = useState('');
  const [docUrl, setDocUrl] = useState('');

  // Status decision & MoU forms
  const [decisionStatus, setDecisionStatus] = useState<OrgStatus>('approved');
  const [decisionReason, setDecisionReason] = useState('');
  const [mouTitle, setMouTitle] = useState('');
  const [mouPartner, setMouPartner] = useState('');
  const [mouRef, setMouRef] = useState('');
  const [mouValidFrom, setMouValidFrom] = useState('');
  const [mouValidUntil, setMouValidUntil] = useState('');

  const agencyMap = useMemo(() => new Map(agencies.map((a) => [a.id, a])), [agencies]);

  const filtered = useMemo(() => {
    return awardingBodies.filter((ab) => {
      const st = ab.org_status || 'pending_verification';
      return statusFilter === 'all' ? true : st === statusFilter;
    });
  }, [awardingBodies, statusFilter]);

  const selectedAb = awardingBodies.find((a) => a.id === selectedId) || null;

  const handleRegisterAb = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const dup = awardingBodies.some(
      (a) => a.name.trim().toLowerCase() === name.trim().toLowerCase()
    );
    if (dup) {
      onBanner({ type: 'error', text: `An Awarding Body named "${name.trim()}" is already registered.` });
      return;
    }

    setBusy(true);
    onBanner(null);
    try {
      const slug = `${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString().slice(-4)}`;
      const docs: OrgSupportingDoc[] = docUrl.trim()
        ? [{ name: 'Recognition reference document', url: docUrl.trim(), doc_type: 'recognition', uploaded_at: new Date().toISOString() }]
        : [];
      const { data, error } = await supabase
        .from('awarding_bodies')
        .insert({
          slug,
          name: name.trim(),
          organisation_type: orgType.trim(),
          contact_email: email.trim(),
          contact_phone: phone.trim(),
          official_website: website.trim(),
          registered_address: address.trim(),
          recognition_reference: recRef.trim(),
          recognition_status: 'pending_verification',
          verification_status: 'unverified',
          org_status: 'pending_verification',
          authorisation_valid_until: validUntil || null,
          authorised_sectors: parseCsvList(sectors),
          authorised_trades: parseCsvList(trades),
          source_document_url: docUrl.trim(),
          supporting_documents: docs,
          relationship_disclaimer:
            'Registration on Skill2Qualify does not establish official recognition by NCVET or any government authority.',
          is_active: false,
        })
        .select('id')
        .single();
      if (error) throw error;

      await supabase.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'admin',
        action: 'ab_registered',
        entity_type: 'awarding_bodies',
        entity_id: data.id,
        summary: `Registered Awarding Body "${name.trim()}" (status: pending_verification)`,
      });

      setName('');
      setEmail('');
      setPhone('');
      setWebsite('');
      setAddress('');
      setRecRef('');
      setValidUntil('');
      setSectors('');
      setTrades('');
      setDocUrl('');
      setShowCreate(false);
      onBanner({ type: 'success', text: 'Awarding Body registered with status "Pending verification".' });
      await onReload();
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Registration failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleStatusDecision = async (ab: AwardingBody) => {
    if (!decisionReason.trim()) {
      onBanner({ type: 'error', text: 'Please enter a decision reason before updating status.' });
      return;
    }
    if (decisionStatus === 'approved' && isExpired(ab.authorisation_valid_until)) {
      onBanner({
        type: 'error',
        text: 'Cannot approve an Awarding Body whose authorisation validity date has expired.',
      });
      return;
    }
    setBusy(true);
    onBanner(null);
    try {
      const { error } = await supabase
        .from('awarding_bodies')
        .update({
          org_status: decisionStatus,
          verification_status: decisionStatus === 'approved' ? 'verified' : decisionStatus,
          recognition_status: decisionStatus,
          decision_reason: decisionReason.trim(),
          is_active: decisionStatus === 'approved',
          reviewed_by: adminId,
          reviewed_at: new Date().toISOString(),
          last_verified_at: decisionStatus === 'approved' ? new Date().toISOString() : ab.last_verified_at,
          updated_at: new Date().toISOString(),
        })
        .eq('id', ab.id);
      if (error) throw error;

      await supabase.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'admin',
        action: `ab_status_${decisionStatus}`,
        entity_type: 'awarding_bodies',
        entity_id: ab.id,
        summary: `Awarding Body "${ab.name}" -> ${decisionStatus}. Reason: ${decisionReason.trim()}`,
      });
      setDecisionReason('');
      onBanner({ type: 'success', text: `Updated "${ab.name}" to ${ORG_STATUS_META[decisionStatus].label}.` });
      await onReload();
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Status update failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleUploadSupportingDoc = async (ab: AwardingBody, file: File) => {
    setBusy(true);
    onBanner(null);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `ab/${ab.id}/${Date.now()}-${safeName}`;
      const { error: upErr } = await supabase.storage
        .from('qualification-sources')
        .upload(path, file, { upsert: false });
      if (upErr) throw upErr;

      const nextDocs: OrgSupportingDoc[] = [
        ...(ab.supporting_documents || []),
        { name: file.name, storage_path: path, doc_type: 'recognition', uploaded_at: new Date().toISOString() },
      ];
      const { error } = await supabase
        .from('awarding_bodies')
        .update({ supporting_documents: nextDocs, updated_at: new Date().toISOString() })
        .eq('id', ab.id);
      if (error) throw error;

      await supabase.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'admin',
        action: 'ab_document_uploaded',
        entity_type: 'awarding_bodies',
        entity_id: ab.id,
        summary: `Uploaded recognition document "${file.name}" for AB "${ab.name}"`,
      });
      onBanner({ type: 'success', text: `Uploaded "${file.name}" for ${ab.name}.` });
      await onReload();
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Document upload failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddMou = async (e: React.FormEvent, ab: AwardingBody) => {
    e.preventDefault();
    if (!mouTitle.trim() || !mouPartner.trim()) return;
    setBusy(true);
    try {
      const nextMous: OrgMouRecord[] = [
        ...(ab.mou_records || []),
        {
          title: mouTitle.trim(),
          partner_name: mouPartner.trim(),
          reference_no: mouRef.trim(),
          valid_from: mouValidFrom || undefined,
          valid_until: mouValidUntil || undefined,
        },
      ];
      const { error } = await supabase
        .from('awarding_bodies')
        .update({ mou_records: nextMous, updated_at: new Date().toISOString() })
        .eq('id', ab.id);
      if (error) throw error;

      await supabase.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'admin',
        action: 'ab_mou_recorded',
        entity_type: 'awarding_bodies',
        entity_id: ab.id,
        summary: `Recorded MoU "${mouTitle.trim()}" with ${mouPartner.trim()} for AB "${ab.name}"`,
      });
      setMouTitle('');
      setMouPartner('');
      setMouRef('');
      setMouValidFrom('');
      setMouValidUntil('');
      onBanner({ type: 'success', text: 'Partnership / MoU record added.' });
      await onReload();
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save MoU.' });
    } finally {
      setBusy(false);
    }
  };

  const openDoc = async (doc: OrgSupportingDoc) => {
    if (doc.url) {
      window.open(doc.url, '_blank', 'noopener,noreferrer');
      return;
    }
    if (doc.storage_path) {
      const { data } = await supabase.storage
        .from('qualification-sources')
        .createSignedUrl(doc.storage_path, 300);
      if (data?.signedUrl) window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#FFFBEB] rounded-[12px] border border-[#FDE68A] px-4 py-3 flex items-start gap-2.5 text-[12px] text-[#92400E]">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
        <div>
          <strong>Boundary notice:</strong> Registering an Awarding Body on Skill2Qualify records organisational metadata for RPL coordination only and does <strong>not</strong> establish official NCVET or government recognition.
        </div>
      </div>

      {/* Filter bar + Register button */}
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'pending_verification', 'under_review', 'approved', 'rejected', 'suspended', 'inactive'] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`h-8 px-2.5 rounded-[7px] text-[12px] font-medium ${
                  statusFilter === st ? 'bg-[#0B2545] text-white' : 'bg-[#F4F6F9] text-[#475569]'
                }`}
              >
                {st === 'all' ? `All (${awardingBodies.length})` : ORG_STATUS_META[st].label}
              </button>
            )
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="h-9 px-3.5 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] text-white text-[13px] font-medium inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" strokeWidth={1.5} />
          <span>{showCreate ? 'Close form' : 'Register Awarding Body'}</span>
        </button>
      </div>

      {/* Register AB Form */}
      {showCreate && (
        <form onSubmit={handleRegisterAb} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
          <div className="text-[14px] font-medium text-[#111827]">Register Awarding Body Organisation</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Organisation name *" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <input type="text" value={orgType} onChange={(e) => setOrgType(e.target.value)} placeholder="Organisation type" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <input type="text" value={recRef} onChange={(e) => setRecRef(e.target.value)} placeholder="Recognition / registration reference no." className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Official contact email" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Official contact phone" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <input type="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="Official website URL" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Registered address" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <input type="text" value={sectors} onChange={(e) => setSectors(e.target.value)} placeholder="Authorised sectors (comma-separated)" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <input type="text" value={trades} onChange={(e) => setTrades(e.target.value)} placeholder="Authorised trades (comma-separated)" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <input type="url" value={docUrl} onChange={(e) => setDocUrl(e.target.value)} placeholder="Official recognition source URL (optional)" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <div>
              <label className="block text-[11px] text-[#64748B] mb-0.5">Authorisation valid until</label>
              <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            </div>
          </div>
          <button type="submit" disabled={busy} className="h-9 px-4 rounded-[8px] bg-[#0B2545] disabled:opacity-50 text-white text-[13px] font-medium">
            {busy ? 'Registering...' : 'Submit AB Registration'}
          </button>
        </form>
      )}

      {/* AB Directory */}
      <div className="bg-white rounded-[12px] border border-[#111827]/10 divide-y divide-[#111827]/10">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-[13px] text-[#64748B]">No Awarding Bodies match the current filter.</div>
        ) : (
          filtered.map((ab) => {
            const st = (ab.org_status || 'pending_verification') as OrgStatus;
            const meta = ORG_STATUS_META[st] || ORG_STATUS_META.pending_verification;
            const expired = isExpired(ab.authorisation_valid_until);
            const abQuals = frameworks.filter((f) => f.awarding_body_id === ab.id);
            const abAssocs = associations.filter((as) => as.awarding_body_id === ab.id && as.status === 'active');
            const abCerts = certTrackings.filter((c) => c.awarding_body_id === ab.id);
            const isOpen = selectedAb?.id === ab.id;
            const abLogs = auditLogs.filter((l) => l.entity_id === ab.id);

            return (
              <div key={ab.id} className="p-5 space-y-3 text-[13px]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Building2 className="w-4 h-4 text-[#0B2545]" strokeWidth={1.5} />
                      <strong className="text-[15px] font-medium text-[#111827]">{ab.name}</strong>
                      <span className={`px-2 py-0.5 rounded-[6px] text-[11px] font-medium border ${meta.cls}`}>{meta.label}</span>
                      {expired && (
                        <span className="px-2 py-0.5 rounded-[6px] text-[11px] font-medium bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] inline-flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" /> Authorisation expired
                        </span>
                      )}
                    </div>
                    <div className="text-[12px] text-[#64748B] flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>Ref: {ab.recognition_reference || 'Unassigned'}</span>
                      {ab.contact_email && <span>{ab.contact_email}</span>}
                      <span>{abQuals.length} qualification(s)</span>
                      <span>{abAssocs.length} active AA link(s)</span>
                      <span>{abCerts.length} certification record(s)</span>
                    </div>
                    {(ab.authorised_sectors?.length || ab.authorised_trades?.length) ? (
                      <div className="text-[12px] text-[#475569]">
                        {ab.authorised_sectors?.length ? `Sectors: ${ab.authorised_sectors.join(', ')}` : ''}
                        {ab.authorised_trades?.length ? ` · Trades: ${ab.authorised_trades.join(', ')}` : ''}
                      </div>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedId(isOpen ? null : ab.id)}
                    className="h-8 px-3 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] font-medium text-[#111827]"
                  >
                    {isOpen ? 'Close review' : 'Inspect & Manage'}
                  </button>
                </div>

                {isOpen && (
                  <div className="pt-3 border-t border-[#111827]/10 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px] bg-[#F8FAFC] p-3.5 rounded-[8px] border border-[#111827]/8">
                      <div><strong>Address:</strong> {ab.registered_address || 'Not provided'}</div>
                      <div><strong>Website:</strong> {ab.official_website ? <a href={ab.official_website} target="_blank" rel="noreferrer" className="text-[#1D5FA7] hover:underline">{ab.official_website}</a> : 'Not provided'}</div>
                      <div><strong>Phone:</strong> {ab.contact_phone || 'Not provided'}</div>
                      <div><strong>Valid Until:</strong> {ab.authorisation_valid_until || 'Not specified'}</div>
                      {ab.decision_reason && <div className="md:col-span-2"><strong>Latest Decision Reason:</strong> {ab.decision_reason}</div>}
                    </div>

                    {/* Verification & Status Decision */}
                    <div className="p-3.5 rounded-[8px] border border-[#111827]/10 space-y-2.5">
                      <div className="text-[13px] font-medium text-[#111827]">Administrative Verification Decision</div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={decisionStatus}
                          onChange={(e) => setDecisionStatus(e.target.value as OrgStatus)}
                          className="h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[12px] bg-white"
                        >
                          {Object.entries(ORG_STATUS_META).map(([k, v]) => (
                            <option key={k} value={k}>{v.label}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={decisionReason}
                          onChange={(e) => setDecisionReason(e.target.value)}
                          placeholder="Mandatory reason for decision *"
                          className="sm:col-span-2 h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[12px]"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleStatusDecision(ab)}
                        className="h-8 px-3.5 rounded-[6px] bg-[#0B2545] text-white text-[12px] font-medium"
                      >
                        Record Decision &amp; Audit Log
                      </button>
                    </div>

                    {/* Supporting Documents */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-medium text-[#111827]">Supporting Recognition Documents ({(ab.supporting_documents || []).length})</span>
                        <label className="h-8 px-3 rounded-[6px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] inline-flex items-center gap-1.5 cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload PDF/Image</span>
                          <input
                            type="file"
                            accept=".pdf,image/jpeg,image/png"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleUploadSupportingDoc(ab, f);
                            }}
                          />
                        </label>
                      </div>
                      {(ab.supporting_documents || []).map((doc, idx) => (
                        <div key={idx} className="flex items-center justify-between p-2.5 rounded-[6px] bg-[#F8FAFC] border border-[#111827]/8 text-[12px]">
                          <span className="inline-flex items-center gap-1.5"><FileText className="w-3.5 h-3.5 text-[#1D5FA7]" />{doc.name}</span>
                          <button type="button" onClick={() => openDoc(doc)} className="text-[#1D5FA7] hover:underline">Inspect</button>
                        </div>
                      ))}
                    </div>

                    {/* Associated AAs & Qualifications */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px]">
                      <div className="p-3 rounded-[8px] bg-[#F8FAFC] border border-[#111827]/8 space-y-1">
                        <div className="font-medium text-[#111827]">Associated Assessment Agencies ({abAssocs.length})</div>
                        {abAssocs.length === 0 ? (
                          <div className="text-[#64748B]">None linked yet (link in Assessment Agencies tab).</div>
                        ) : (
                          abAssocs.map((as) => (
                            <div key={as.id} className="text-[#334155]">
                              • {agencyMap.get(as.assessment_agency_id)?.name || 'Agency'} {as.agreement_reference ? `(Ref: ${as.agreement_reference})` : ''}
                            </div>
                          ))
                        )}
                      </div>
                      <div className="p-3 rounded-[8px] bg-[#F8FAFC] border border-[#111827]/8 space-y-1">
                        <div className="font-medium text-[#111827]">Associated Qualifications ({abQuals.length})</div>
                        {abQuals.length === 0 ? (
                          <div className="text-[#64748B]">None mapped yet (map in Qualifications &amp; Criteria).</div>
                        ) : (
                          abQuals.map((q) => (
                            <div key={q.id} className="text-[#334155]">• {q.title} ({q.qualification_code || 'Demo'})</div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Partnership & MoU Records */}
                    <form onSubmit={(e) => handleAddMou(e, ab)} className="p-3.5 rounded-[8px] border border-[#111827]/10 space-y-2">
                      <div className="text-[13px] font-medium text-[#111827]">Partnership &amp; MoU Records ({(ab.mou_records || []).length})</div>
                      {(ab.mou_records || []).map((m, i) => (
                        <div key={i} className="text-[12px] p-2 rounded bg-[#F8FAFC] border border-[#111827]/8">
                          <strong>{m.title}</strong> with {m.partner_name} {m.reference_no ? `· Ref: ${m.reference_no}` : ''}
                          {(m.valid_from || m.valid_until) && ` · Valid: ${m.valid_from || '—'} to ${m.valid_until || '—'}`}
                        </div>
                      ))}
                      <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-1">
                        <input type="text" required value={mouTitle} onChange={(e) => setMouTitle(e.target.value)} placeholder="MoU title *" className="h-8 px-2.5 rounded border border-[#111827]/15 text-[12px]" />
                        <input type="text" required value={mouPartner} onChange={(e) => setMouPartner(e.target.value)} placeholder="Partner org *" className="h-8 px-2.5 rounded border border-[#111827]/15 text-[12px]" />
                        <input type="text" value={mouRef} onChange={(e) => setMouRef(e.target.value)} placeholder="Ref no." className="h-8 px-2.5 rounded border border-[#111827]/15 text-[12px]" />
                        <input type="date" value={mouValidFrom} onChange={(e) => setMouValidFrom(e.target.value)} className="h-8 px-2 rounded border border-[#111827]/15 text-[12px]" />
                        <input type="date" value={mouValidUntil} onChange={(e) => setMouValidUntil(e.target.value)} className="h-8 px-2 rounded border border-[#111827]/15 text-[12px]" />
                      </div>
                      <button type="submit" disabled={busy} className="h-8 px-3 rounded-[6px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] font-medium">
                        + Record MoU
                      </button>
                    </form>

                    {/* Activity History */}
                    {abLogs.length > 0 && (
                      <div className="space-y-1 text-[12px]">
                        <div className="font-medium text-[#111827] flex items-center gap-1.5">
                          <History className="w-3.5 h-3.5 text-[#64748B]" />
                          <span>Organisation Activity History ({abLogs.length})</span>
                        </div>
                        {abLogs.slice(0, 6).map((l) => (
                          <div key={l.id} className="text-[#475569]">
                            <span className="font-mono text-[11px] text-[#64748B]">{new Date(l.created_at).toLocaleDateString()}</span> — {l.summary}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export function AdminAssessmentAgenciesTab({
  adminId,
  agencies,
  awardingBodies,
  associations,
  assessorAssociations,
  assessments,
  profiles,
  auditLogs,
  onReload,
  onBanner,
}: {
  adminId: string;
  agencies: AssessmentAgency[];
  awardingBodies: AwardingBody[];
  associations: AbAaAssociation[];
  assessorAssociations: AssessorAgencyAssociation[];
  assessments: Assessment[];
  profiles: ExtendedProfile[];
  auditLogs: AuditLogRecord[];
  onReload: () => Promise<void>;
  onBanner: (b: { type: 'success' | 'error'; text: string } | null) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<'all' | OrgStatus>('all');
  const [showCreate, setShowCreate] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Register AA form
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [website, setWebsite] = useState('');
  const [address, setAddress] = useState('');
  const [empRef, setEmpRef] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [capacity, setCapacity] = useState(15);
  const [sectors, setSectors] = useState('');
  const [trades, setTrades] = useState('');

  // Status decision
  const [decisionStatus, setDecisionStatus] = useState<OrgStatus>('approved');
  const [decisionReason, setDecisionReason] = useState('');

  // AB <-> AA Association form
  const [linkAbId, setLinkAbId] = useState('');
  const [linkRef, setLinkRef] = useState('');
  const [linkSectors, setLinkSectors] = useState('');
  const [linkValidUntil, setLinkValidUntil] = useState('');

  const abMap = useMemo(() => new Map(awardingBodies.map((a) => [a.id, a])), [awardingBodies]);
  const profMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  const filtered = useMemo(() => {
    return agencies.filter((aa) => {
      const st = aa.org_status || 'pending_verification';
      return statusFilter === 'all' ? true : st === statusFilter;
    });
  }, [agencies, statusFilter]);

  const handleRegisterAa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (agencies.some((a) => a.name.trim().toLowerCase() === name.trim().toLowerCase())) {
      onBanner({ type: 'error', text: `An Assessment Agency named "${name.trim()}" is already registered.` });
      return;
    }

    setBusy(true);
    onBanner(null);
    try {
      const slug = `${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString().slice(-4)}`;
      const { data, error } = await supabase
        .from('assessment_agencies')
        .insert({
          slug,
          name: name.trim(),
          contact_email: email.trim(),
          contact_phone: phone.trim(),
          official_website: website.trim(),
          registered_address: address.trim(),
          empanelment_reference: empRef.trim(),
          empanelment_valid_until: validUntil || null,
          assessment_capacity: Math.max(0, Number(capacity) || 10),
          authorised_sectors: parseCsvList(sectors),
          authorised_trades: parseCsvList(trades),
          org_status: 'pending_verification',
          verification_status: 'unverified',
          relationship_disclaimer:
            'Registration on Skill2Qualify does not automatically establish official empanelment or authorisation to issue qualifications/certificates.',
          is_active: false,
        })
        .select('id')
        .single();
      if (error) throw error;

      await supabase.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'admin',
        action: 'aa_registered',
        entity_type: 'assessment_agencies',
        entity_id: data.id,
        summary: `Registered Assessment Agency "${name.trim()}" (status: pending_verification)`,
      });

      setName('');
      setEmail('');
      setPhone('');
      setWebsite('');
      setAddress('');
      setEmpRef('');
      setValidUntil('');
      setSectors('');
      setTrades('');
      setShowCreate(false);
      onBanner({ type: 'success', text: 'Assessment Agency registered with status "Pending verification".' });
      await onReload();
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'AA registration failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleStatusDecision = async (aa: AssessmentAgency) => {
    if (!decisionReason.trim()) {
      onBanner({ type: 'error', text: 'Please enter a decision reason.' });
      return;
    }
    if (decisionStatus === 'approved' && isExpired(aa.empanelment_valid_until)) {
      onBanner({ type: 'error', text: 'Cannot approve an Assessment Agency with an expired empanelment date.' });
      return;
    }
    setBusy(true);
    onBanner(null);
    try {
      const { error } = await supabase
        .from('assessment_agencies')
        .update({
          org_status: decisionStatus,
          verification_status: decisionStatus === 'approved' ? 'verified' : decisionStatus,
          decision_reason: decisionReason.trim(),
          is_active: decisionStatus === 'approved',
          reviewed_by: adminId,
          reviewed_at: new Date().toISOString(),
          last_verified_at: decisionStatus === 'approved' ? new Date().toISOString() : aa.last_verified_at,
          updated_at: new Date().toISOString(),
        })
        .eq('id', aa.id);
      if (error) throw error;

      await supabase.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'admin',
        action: `aa_status_${decisionStatus}`,
        entity_type: 'assessment_agencies',
        entity_id: aa.id,
        summary: `Assessment Agency "${aa.name}" -> ${decisionStatus}. Reason: ${decisionReason.trim()}`,
      });
      setDecisionReason('');
      onBanner({ type: 'success', text: `Updated "${aa.name}" to ${ORG_STATUS_META[decisionStatus].label}.` });
      await onReload();
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Status update failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleLinkAb = async (e: React.FormEvent, aa: AssessmentAgency) => {
    e.preventDefault();
    if (!linkAbId) return;
    const ab = abMap.get(linkAbId);
    if (!ab) return;

    // Validate organisational authorisations & sector overlap
    if ((aa.org_status || 'pending_verification') !== 'approved') {
      onBanner({ type: 'error', text: 'Assessment Agency must be Approved before associating with an Awarding Body.' });
      return;
    }
    if ((ab.org_status || 'pending_verification') !== 'approved') {
      onBanner({ type: 'error', text: 'Awarding Body must be Approved before associating with an Assessment Agency.' });
      return;
    }
    if (isExpired(aa.empanelment_valid_until) || isExpired(ab.authorisation_valid_until) || isExpired(linkValidUntil)) {
      onBanner({ type: 'error', text: 'Cannot create association with an expired authorisation or agreement date.' });
      return;
    }
    if (!hasSectorOverlap(ab.authorised_sectors, aa.authorised_sectors)) {
      onBanner({
        type: 'error',
        text: `Sector mismatch: AB "${ab.name}" and AA "${aa.name}" do not share any overlapping authorised sector.`,
      });
      return;
    }

    setBusy(true);
    onBanner(null);
    try {
      const { error } = await supabase.from('ab_aa_associations').upsert(
        {
          awarding_body_id: ab.id,
          assessment_agency_id: aa.id,
          agreement_reference: linkRef.trim(),
          authorised_sectors: parseCsvList(linkSectors),
          valid_until: linkValidUntil || null,
          status: 'active',
          created_by: adminId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'awarding_body_id,assessment_agency_id' }
      );
      if (error) throw error;

      await supabase.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'admin',
        action: 'ab_aa_associated',
        entity_type: 'ab_aa_associations',
        entity_id: aa.id,
        summary: `Associated AA "${aa.name}" with AB "${ab.name}" (Ref: ${linkRef.trim() || 'N/A'})`,
      });
      setLinkAbId('');
      setLinkRef('');
      setLinkSectors('');
      setLinkValidUntil('');
      onBanner({ type: 'success', text: `Associated "${aa.name}" with "${ab.name}".` });
      await onReload();
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Association failed.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#FFFBEB] rounded-[12px] border border-[#FDE68A] px-4 py-3 flex items-start gap-2.5 text-[12px] text-[#92400E]">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
        <div>
          <strong>Boundary notice:</strong> Assessment Agencies coordinate practical evaluations through verified assessors. An Assessment Agency does <strong>not</strong> have authority to issue qualifications or official certificates.
        </div>
      </div>

      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'pending_verification', 'under_review', 'approved', 'rejected', 'suspended', 'inactive'] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`h-8 px-2.5 rounded-[7px] text-[12px] font-medium ${
                  statusFilter === st ? 'bg-[#0B2545] text-white' : 'bg-[#F4F6F9] text-[#475569]'
                }`}
              >
                {st === 'all' ? `All (${agencies.length})` : ORG_STATUS_META[st].label}
              </button>
            )
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="h-9 px-3.5 rounded-[8px] bg-[#1D5FA7] hover:bg-[#164A85] text-white text-[13px] font-medium inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" strokeWidth={1.5} />
          <span>{showCreate ? 'Close form' : 'Register Assessment Agency'}</span>
        </button>
      </div>

      {showCreate && (
        <form onSubmit={handleRegisterAa} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
          <div className="text-[14px] font-medium text-[#111827]">Register Assessment Agency Organisation</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Agency name *" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <input type="text" value={empRef} onChange={(e) => setEmpRef(e.target.value)} placeholder="Empanelment / recognition ref" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <input type="number" min={0} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} placeholder="Assessment capacity" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Official email" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Official phone" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <input type="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="Official website" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Registered address" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <input type="text" value={sectors} onChange={(e) => setSectors(e.target.value)} placeholder="Authorised sectors (comma-separated)" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <input type="text" value={trades} onChange={(e) => setTrades(e.target.value)} placeholder="Authorised trades (comma-separated)" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <div>
              <label className="block text-[11px] text-[#64748B] mb-0.5">Empanelment valid until</label>
              <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="w-full h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            </div>
          </div>
          <button type="submit" disabled={busy} className="h-9 px-4 rounded-[8px] bg-[#0B2545] disabled:opacity-50 text-white text-[13px] font-medium">
            {busy ? 'Registering...' : 'Submit AA Registration'}
          </button>
        </form>
      )}

      <div className="bg-white rounded-[12px] border border-[#111827]/10 divide-y divide-[#111827]/10">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-[13px] text-[#64748B]">No Assessment Agencies match the current filter.</div>
        ) : (
          filtered.map((aa) => {
            const st = (aa.org_status || 'pending_verification') as OrgStatus;
            const meta = ORG_STATUS_META[st] || ORG_STATUS_META.pending_verification;
            const expired = isExpired(aa.empanelment_valid_until);
            const aaLinks = associations.filter((as) => as.assessment_agency_id === aa.id && as.status === 'active');
            const aaAssessors = assessorAssociations.filter(
              (a) => a.assessment_agency_id === aa.id && a.association_status === 'active'
            );
            const activeWorkload = assessments.filter(
              (a) =>
                (a as Assessment & { assessment_agency_id?: string | null }).assessment_agency_id === aa.id &&
                !a.signed_off
            ).length;
            const totalCoordinated = assessments.filter(
              (a) => (a as Assessment & { assessment_agency_id?: string | null }).assessment_agency_id === aa.id
            ).length;
            const isOpen = selectedId === aa.id;
            const aaLogs = auditLogs.filter((l) => l.entity_id === aa.id);

            return (
              <div key={aa.id} className="p-5 space-y-3 text-[13px]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <ClipboardList className="w-4 h-4 text-[#0B2545]" strokeWidth={1.5} />
                      <strong className="text-[15px] font-medium text-[#111827]">{aa.name}</strong>
                      <span className={`px-2 py-0.5 rounded-[6px] text-[11px] font-medium border ${meta.cls}`}>{meta.label}</span>
                      {expired && (
                        <span className="px-2 py-0.5 rounded-[6px] text-[11px] font-medium bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]">
                          Empanelment expired
                        </span>
                      )}
                    </div>
                    <div className="text-[12px] text-[#64748B] flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>Ref: {aa.empanelment_reference || 'Unassigned'}</span>
                      <span>Capacity: {activeWorkload} active / {aa.assessment_capacity ?? 10} max</span>
                      <span>{aaLinks.length} AB link(s)</span>
                      <span>{aaAssessors.length} associated assessor(s)</span>
                      <span>{totalCoordinated} total assessment(s)</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedId(isOpen ? null : aa.id)}
                    className="h-8 px-3 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] font-medium"
                  >
                    {isOpen ? 'Close review' : 'Inspect & Manage'}
                  </button>
                </div>

                {isOpen && (
                  <div className="pt-3 border-t border-[#111827]/10 space-y-4">
                    {/* Verification Decision */}
                    <div className="p-3.5 rounded-[8px] border border-[#111827]/10 space-y-2.5">
                      <div className="text-[13px] font-medium text-[#111827]">Administrative Verification Decision</div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={decisionStatus}
                          onChange={(e) => setDecisionStatus(e.target.value as OrgStatus)}
                          className="h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[12px] bg-white"
                        >
                          {Object.entries(ORG_STATUS_META).map(([k, v]) => (
                            <option key={k} value={k}>{v.label}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={decisionReason}
                          onChange={(e) => setDecisionReason(e.target.value)}
                          placeholder="Mandatory reason for decision *"
                          className="sm:col-span-2 h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[12px]"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleStatusDecision(aa)}
                        className="h-8 px-3.5 rounded-[6px] bg-[#0B2545] text-white text-[12px] font-medium"
                      >
                        Record Decision &amp; Audit Log
                      </button>
                    </div>

                    {/* Many-to-Many AB Association */}
                    <form onSubmit={(e) => handleLinkAb(e, aa)} className="p-3.5 rounded-[8px] bg-[#F8FAFC] border border-[#111827]/10 space-y-2.5">
                      <div className="text-[13px] font-medium text-[#111827] flex items-center gap-1.5">
                        <Link2 className="w-4 h-4 text-[#1D5FA7]" />
                        <span>Associated Awarding Bodies ({aaLinks.length})</span>
                      </div>
                      {aaLinks.map((lnk) => (
                        <div key={lnk.id} className="flex items-center justify-between text-[12px] bg-white p-2 rounded border border-[#111827]/8">
                          <span>
                            <strong>{abMap.get(lnk.awarding_body_id)?.name || 'Awarding Body'}</strong>
                            {lnk.agreement_reference ? ` · Ref: ${lnk.agreement_reference}` : ''}
                            {lnk.valid_until ? ` · Valid until: ${lnk.valid_until}` : ''}
                          </span>
                          <span className="text-[#15803D] inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Active
                          </span>
                        </div>
                      ))}
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1">
                        <select value={linkAbId} onChange={(e) => setLinkAbId(e.target.value)} className="h-8 px-2 rounded border border-[#111827]/15 text-[12px] bg-white">
                          <option value="">Select approved AB...</option>
                          {awardingBodies.map((ab) => (
                            <option key={ab.id} value={ab.id}>
                              {ab.name} ({ab.org_status || 'pending'})
                            </option>
                          ))}
                        </select>
                        <input type="text" value={linkRef} onChange={(e) => setLinkRef(e.target.value)} placeholder="Agreement ref" className="h-8 px-2.5 rounded border border-[#111827]/15 text-[12px]" />
                        <input type="text" value={linkSectors} onChange={(e) => setLinkSectors(e.target.value)} placeholder="Sectors" className="h-8 px-2.5 rounded border border-[#111827]/15 text-[12px]" />
                        <input type="date" value={linkValidUntil} onChange={(e) => setLinkValidUntil(e.target.value)} className="h-8 px-2 rounded border border-[#111827]/15 text-[12px]" />
                      </div>
                      <button type="submit" disabled={busy || !linkAbId} className="h-8 px-3 rounded-[6px] bg-[#1D5FA7] disabled:opacity-50 text-white text-[12px] font-medium">
                        Associate with Awarding Body
                      </button>
                    </form>

                    {/* Associated Assessors */}
                    <div className="p-3 rounded-[8px] bg-[#F8FAFC] border border-[#111827]/8 text-[12px] space-y-1">
                      <div className="font-medium text-[#111827]">Associated Assessors ({aaAssessors.length})</div>
                      {aaAssessors.length === 0 ? (
                        <div className="text-[#64748B]">No assessors associated yet (link assessors inside the Assessors tab).</div>
                      ) : (
                        aaAssessors.map((as) => {
                          const p = profMap.get(as.assessor_id);
                          return (
                            <div key={as.id} className="text-[#334155]">
                              • {p?.full_name || p?.email || 'Assessor'} · Reg: {as.assessor_reg_ref || '—'} · Credentials: {as.credential_verified ? 'Verified' : 'Unverified'}
                            </div>
                          );
                        })
                      )}
                    </div>

                    {aaLogs.length > 0 && (
                      <div className="space-y-1 text-[12px]">
                        <div className="font-medium text-[#111827]">Verification &amp; Activity History ({aaLogs.length})</div>
                        {aaLogs.slice(0, 5).map((l) => (
                          <div key={l.id} className="text-[#475569]">
                            <span className="font-mono text-[11px] text-[#64748B]">{new Date(l.created_at).toLocaleDateString()}</span> — {l.summary}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
