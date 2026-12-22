import React, { useState } from 'react';
import { Send, Award, CheckCircle2, Download } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { downloadPdfReport } from '../../services/api';
import { AssessmentStatusBadge } from '../../components/StatusBadges';
import type {
  Assessment,
  AssessmentAgency,
  AwardingBody,
  CertificateRecord,
  ExtendedProfile,
  ExtendedQualificationFramework,
  ReferralRecord,
} from '../../types/platform';

export function AdminOperationsAndCertificates({
  adminId,
  mode,
  profiles,
  frameworks,
  awardingBodies,
  agencies,
  assessments,
  referrals,
  certificates,
  onReload,
  onBanner,
}: {
  adminId: string;
  mode: 'assessments' | 'referrals' | 'outcomes' | 'certificates';
  profiles: ExtendedProfile[];
  frameworks: ExtendedQualificationFramework[];
  awardingBodies: AwardingBody[];
  agencies: AssessmentAgency[];
  assessments: Assessment[];
  referrals: ReferralRecord[];
  certificates: CertificateRecord[];
  onReload: () => Promise<void>;
  onBanner: (b: { type: 'success' | 'error'; text: string } | null) => void;
}) {
  const candidates = profiles.filter((p) => p.role === 'candidate');
  const profMap = new Map(profiles.map((p) => [p.id, p]));
  const fwMap = new Map(frameworks.map((f) => [f.id, f]));
  const abMap = new Map(awardingBodies.map((a) => [a.id, a]));

  // Referral creation
  const [refCand, setRefCand] = useState('');
  const [refFw, setRefFw] = useState(frameworks[0]?.id || '');
  const [refAb, setRefAb] = useState(awardingBodies[0]?.id || '');
  const [refAa, setRefAa] = useState(agencies[0]?.id || '');
  const [refNote, setRefNote] = useState('');

  // Certificate creation (Hybrid 3 methods)
  const [certCand, setCertCand] = useState('');
  const [certFw, setCertFw] = useState(frameworks[0]?.id || '');
  const [certAb, setCertAb] = useState(awardingBodies[0]?.id || '');
  const [certNum, setCertNum] = useState('');
  const [certDate, setCertDate] = useState('');
  const [certDecision, setCertDecision] = useState<CertificateRecord['certification_decision_status']>('approved_by_ab');
  const [certMethod, setCertMethod] = useState<CertificateRecord['integration_method']>('official_portal_link');
  const [certUrl, setCertUrl] = useState('');
  const [certFile, setCertFile] = useState<File | null>(null);
  const [savingCert, setSavingCert] = useState(false);

  const handleCreateReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refCand) return;
    const code = `REF-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;
    const { data, error } = await supabase
      .from('referrals')
      .insert({
        referral_reference: code,
        candidate_id: refCand,
        framework_id: refFw || null,
        awarding_body_id: refAb || null,
        assessment_agency_id: refAa || null,
        status: 'initiated',
        notes: refNote.trim(),
        next_action: 'Awaiting Assessment Agency / Awarding Body review',
        referred_by: adminId,
      })
      .select('id')
      .single();
    if (error) {
      onBanner({ type: 'error', text: error.message });
      return;
    }
    if (data?.id) {
      await supabase.from('referral_status_history').insert({
        referral_id: data.id,
        previous_status: '',
        new_status: 'initiated',
        note: refNote.trim() || 'Referral initiated by administrator',
        changed_by: adminId,
      });
    }
    await supabase.from('notifications').insert({
      user_id: refCand,
      category: 'referral',
      title: `External RPL referral created (${code})`,
      message: 'Your record has been referred for Awarding Body / Assessment Agency coordination.',
      created_by: adminId,
    });
    await supabase.from('audit_logs').insert({
      actor_id: adminId,
      actor_role: 'admin',
      action: 'referral_created',
      entity_type: 'referrals',
      entity_id: code,
      summary: `Created referral ${code}`,
    });
    setRefCand('');
    setRefNote('');
    onBanner({ type: 'success', text: `Referral ${code} created and candidate notified.` });
    await onReload();
  };

  const handleAdvanceReferral = async (r: ReferralRecord, newStatus: ReferralRecord['status']) => {
    const { error } = await supabase
      .from('referrals')
      .update({ status: newStatus, updated_at: new Date().toISOString() })
      .eq('id', r.id);
    if (error) {
      onBanner({ type: 'error', text: error.message });
      return;
    }
    await supabase.from('referral_status_history').insert({
      referral_id: r.id,
      previous_status: r.status,
      new_status: newStatus,
      note: `Updated to ${newStatus}`,
      changed_by: adminId,
    });
    await supabase.from('notifications').insert({
      user_id: r.candidate_id,
      category: 'referral',
      title: `Referral ${r.referral_reference} updated`,
      message: `Status changed to: ${newStatus.replace(/_/g, ' ')}.`,
      created_by: adminId,
    });
    onBanner({ type: 'success', text: `Referral ${r.referral_reference} updated to ${newStatus}.` });
    await onReload();
  };

  const handleCreateCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!certCand) return;
    setSavingCert(true);
    onBanner(null);
    try {
      let storagePath = '';
      let origName = '';
      if (certMethod === 'verified_upload' && certFile) {
        const safe = certFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        storagePath = `${certCand}/${Date.now()}-${safe}`;
        origName = certFile.name;
        const { error: upErr } = await supabase.storage
          .from('certificate-documents')
          .upload(storagePath, certFile, { upsert: false });
        if (upErr) throw upErr;
      }

      const docAvail: CertificateRecord['document_availability'] =
        storagePath
          ? 'uploaded_pdf'
          : certUrl.trim()
          ? 'official_portal_link'
          : certMethod === 'ab_api_future'
          ? 'ab_api_pending'
          : 'not_available';

      const { data, error } = await supabase
        .from('certificates')
        .insert({
          candidate_id: certCand,
          framework_id: certFw || null,
          awarding_body_id: certAb || null,
          certificate_number: certNum.trim(),
          issue_date: certDate || null,
          certification_decision_status: certDecision,
          document_availability: docAvail,
          integration_method: certMethod,
          storage_path: storagePath,
          original_filename: origName,
          official_portal_url: certUrl.trim(),
          source_verification_status: 'verified_by_admin',
          verification_method: certMethod === 'verified_upload' ? 'Verified original AB PDF upload' : 'Verified official AB portal link',
          verified_by: adminId,
          verified_at: new Date().toISOString(),
        })
        .select('id')
        .single();
      if (error) throw error;

      if (data?.id) {
        await supabase.from('certificate_verification_history').insert({
          certificate_id: data.id,
          action: 'recorded_and_verified',
          status_after: 'verified_by_admin',
          notes: `Recorded via ${certMethod}`,
          actor_id: adminId,
        });
      }
      await supabase.from('notifications').insert({
        user_id: certCand,
        category: 'certificate',
        title: 'Awarding Body certificate record available',
        message: 'A verified Awarding Body certificate record is now available in My Certificates.',
        created_by: adminId,
      });
      await supabase.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'admin',
        action: 'certificate_recorded',
        entity_type: 'certificates',
        entity_id: certNum.trim() || data?.id || '',
        summary: `Recorded AB certificate (${certDecision}) for candidate ${certCand}`,
      });
      setCertCand('');
      setCertNum('');
      setCertUrl('');
      setCertFile(null);
      onBanner({ type: 'success', text: 'Certificate record saved, verified, and candidate notified.' });
      await onReload();
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save certificate.' });
    } finally {
      setSavingCert(false);
    }
  };

  if (mode === 'referrals') {
    return (
      <div className="space-y-6">
        <form onSubmit={handleCreateReferral} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[15px] font-medium text-[#111827]">
              <Send className="w-4 h-4 text-[#1D5FA7]" strokeWidth={1.5} />
              <span>Create External AB / AA Referral</span>
            </div>
            <button type="button" onClick={() => downloadPdfReport('referral-report')} className="h-8 px-3 rounded-[6px] border border-[#111827]/15 text-[12px] inline-flex items-center gap-1">
              <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Referral Report PDF</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select required value={refCand} onChange={(e) => setRefCand(e.target.value)} className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
              <option value="">Select candidate *</option>
              {candidates.map((c) => <option key={c.id} value={c.id}>{c.full_name || c.email}</option>)}
            </select>
            <select value={refFw} onChange={(e) => setRefFw(e.target.value)} className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
              {frameworks.map((f) => <option key={f.id} value={f.id}>{f.title}</option>)}
            </select>
            <select value={refAb} onChange={(e) => setRefAb(e.target.value)} className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
              {awardingBodies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <select value={refAa} onChange={(e) => setRefAa(e.target.value)} className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
              {agencies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <input type="text" value={refNote} onChange={(e) => setRefNote(e.target.value)} placeholder="External coordination notes" className="w-full h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
          <button type="submit" className="h-9 px-4 rounded-[8px] bg-[#1D5FA7] text-white text-[13px] font-medium">Create Referral</button>
        </form>

        <div className="bg-white rounded-[12px] border border-[#111827]/10 divide-y divide-[#111827]/10">
          {referrals.length === 0 ? (
            <div className="p-6 text-[13px] text-[#475569]">No referrals logged yet.</div>
          ) : (
            referrals.map((r) => (
              <div key={r.id} className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-[13px]">
                <div>
                  <div className="font-mono font-medium text-[#0B2545]">{r.referral_reference}</div>
                  <div className="text-[12px] text-[#64748B]">
                    {profMap.get(r.candidate_id)?.full_name || r.candidate_id} · {r.framework_id ? fwMap.get(r.framework_id)?.title : ''} · AB: {r.awarding_body_id ? abMap.get(r.awarding_body_id)?.name : '—'}
                  </div>
                </div>
                <select
                  value={r.status}
                  onChange={(e) => handleAdvanceReferral(r, e.target.value as ReferralRecord['status'])}
                  className="h-9 px-2.5 rounded-[8px] border border-[#111827]/15 text-[12px] bg-white"
                >
                  {['draft', 'initiated', 'submitted_to_aa', 'assessment_completed', 'submitted_to_ab', 'ab_under_review', 'certified_by_ab', 'not_certified', 'closed'].map((s) => (
                    <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                  ))}
                </select>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (mode === 'certificates') {
    return (
      <div className="space-y-6">
        <div className="p-3.5 rounded-[10px] bg-[#FFFBEB] border border-[#FDE68A] text-[12px] text-[#92400E]">
          <strong>Hybrid Certificate Integrity Rule:</strong> Only record certificates confirmed by a recognised Awarding Body. Upload original AB PDFs or record official AB verification portal links. Never generate fabricated certificates.
        </div>

        <form onSubmit={handleCreateCertificate} className="bg-white rounded-[12px] border border-[#111827]/10 p-5 space-y-3">
          <div className="flex items-center gap-2 text-[15px] font-medium text-[#111827]">
            <Award className="w-4 h-4 text-[#D99B16]" strokeWidth={1.75} />
            <span>Record &amp; Verify Awarding Body Certificate</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <select required value={certCand} onChange={(e) => setCertCand(e.target.value)} className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
              <option value="">Select candidate *</option>
              {candidates.map((c) => <option key={c.id} value={c.id}>{c.full_name || c.email}</option>)}
            </select>
            <select value={certFw} onChange={(e) => setCertFw(e.target.value)} className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
              {frameworks.map((f) => <option key={f.id} value={f.id}>{f.title}</option>)}
            </select>
            <select value={certAb} onChange={(e) => setCertAb(e.target.value)} className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
              {awardingBodies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <input type="text" value={certNum} onChange={(e) => setCertNum(e.target.value)} placeholder="AB Certificate reference number" className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <input type="date" value={certDate} onChange={(e) => setCertDate(e.target.value)} className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            <select value={certDecision} onChange={(e) => setCertDecision(e.target.value as CertificateRecord['certification_decision_status'])} className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
              <option value="pending_ab_decision">Pending AB decision</option>
              <option value="approved_by_ab">Approved by AB</option>
              <option value="not_approved">Not approved</option>
            </select>
            <select value={certMethod} onChange={(e) => setCertMethod(e.target.value as CertificateRecord['integration_method'])} className="h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px] bg-white">
              <option value="official_portal_link">Method 2: Official AB portal link</option>
              <option value="verified_upload">Method 1: Upload verified original AB PDF</option>
              <option value="ab_api_future">Method 3: Future authorised AB API</option>
            </select>
            {certMethod === 'verified_upload' ? (
              <input type="file" accept=".pdf,image/jpeg,image/png" onChange={(e) => setCertFile(e.target.files?.[0] || null)} className="sm:col-span-2 text-[13px] self-center" />
            ) : (
              <input type="url" value={certUrl} onChange={(e) => setCertUrl(e.target.value)} placeholder="Official Awarding Body certificate verification URL" className="sm:col-span-2 h-10 px-3 rounded-[8px] border border-[#111827]/15 text-[13px]" />
            )}
          </div>
          <button type="submit" disabled={savingCert} className="h-9 px-4 rounded-[8px] bg-[#15803D] text-white text-[13px] font-medium inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
            <span>{savingCert ? 'Saving...' : 'Save & Verify Certificate Record'}</span>
          </button>
        </form>

        <div className="bg-white rounded-[12px] border border-[#111827]/10 divide-y divide-[#111827]/10">
          {certificates.length === 0 ? (
            <div className="p-6 text-[13px] text-[#475569]">No certificate records yet.</div>
          ) : (
            certificates.map((c) => (
              <div key={c.id} className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-[13px]">
                <div>
                  <div className="font-medium text-[#111827]">
                    {profMap.get(c.candidate_id)?.full_name || c.candidate_id} — {c.framework_id ? fwMap.get(c.framework_id)?.title : ''}
                  </div>
                  <div className="text-[12px] text-[#64748B] font-mono">
                    Ref: {c.certificate_number || 'Pending'} · AB Decision: {c.certification_decision_status} · Availability: {c.document_availability} · Source: {c.source_verification_status}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // Assessments & Outcomes monitoring (Admin CANNOT alter assessor scores!)
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-5">
        <h2 className="text-[16px] font-medium text-[#111827]">
          {mode === 'outcomes' ? 'Assessment Outcome & External AB Tracking' : 'Platform Assessment Monitoring'}
        </h2>
        <p className="text-[12px] text-[#475569] mt-0.5">
          Administrators coordinate schedules and record external AB decision updates, and cannot alter human assessor scores (enforced by PostgreSQL RLS).
        </p>
      </div>
      <div className="bg-white rounded-[12px] border border-[#111827]/10 divide-y divide-[#111827]/10">
        {assessments.length === 0 ? (
          <div className="p-6 text-[13px] text-[#475569]">No assessments recorded yet.</div>
        ) : (
          assessments.map((a) => {
            const ext = a as Assessment & { ab_decision_status?: string };
            return (
              <div key={a.id} className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-[13px]">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[#111827]">
                      {profMap.get(a.candidate_id)?.full_name || a.candidate_id}
                    </span>
                    <AssessmentStatusBadge status={a.status} />
                  </div>
                  <div className="text-[12px] text-[#64748B] mt-0.5">
                    {fwMap.get(a.framework_id)?.title} · Assessor: {profMap.get(a.assessor_id)?.full_name || '—'} · Signed off: {a.signed_off ? 'Yes' : 'No'}
                  </div>
                </div>
                {mode === 'outcomes' && (
                  <select
                    value={ext.ab_decision_status || 'not_submitted'}
                    onChange={async (e) => {
                      await supabase.from('assessments').update({ ab_decision_status: e.target.value }).eq('id', a.id);
                      await supabase.from('audit_logs').insert({
                        actor_id: adminId,
                        actor_role: 'admin',
                        action: 'ab_decision_status_updated',
                        entity_type: 'assessments',
                        entity_id: a.id,
                        summary: `Updated external AB decision status to ${e.target.value}`,
                      });
                      await onReload();
                    }}
                    className="h-9 px-2.5 rounded-[8px] border border-[#111827]/15 text-[12px] bg-white"
                  >
                    <option value="not_submitted">AB: Not submitted</option>
                    <option value="submitted_to_ab">AB: Submitted to AB</option>
                    <option value="under_ab_review">AB: Under review</option>
                    <option value="ab_certified">AB: External certification confirmed</option>
                    <option value="ab_deferred">AB: Deferred / more evidence</option>
                  </select>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
