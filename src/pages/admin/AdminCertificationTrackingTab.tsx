import React, { useMemo, useState } from 'react';
import { Award, ShieldAlert, CheckCircle2, Plus } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type {
  Assessment,
  AssessmentAgency,
  AwardingBody,
  CertificationProcessingStatus,
  CertificationTrackingRecord,
  ExtendedProfile,
  ExtendedQualificationFramework,
} from '../../types/platform';

const CERT_STATUS_META: Record<CertificationProcessingStatus, { label: string; cls: string }> = {
  not_eligible: { label: 'Not eligible for submission', cls: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]' },
  awaiting_assessor_sign_off: { label: 'Awaiting assessor sign-off', cls: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]' },
  ready_for_submission: { label: 'Ready for external submission', cls: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]' },
  submitted_to_ab: { label: 'Submitted to Awarding Body', cls: 'bg-[#EFF6FF] text-[#1D5FA7] border-[#BFDBFE]' },
  under_ab_review: { label: 'Under Awarding Body review', cls: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]' },
  additional_info_requested: { label: 'Additional information requested', cls: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]' },
  certification_approved: { label: 'Certification approved (AB)', cls: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]' },
  certification_not_approved: { label: 'Certification not approved', cls: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]' },
  certificate_issued: { label: 'Certificate issued (AB)', cls: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]' },
};

export function AdminCertificationTrackingTab({
  adminId,
  certTrackings,
  assessments,
  profiles,
  frameworks,
  awardingBodies,
  agencies,
  onReload,
  onBanner,
}: {
  adminId: string;
  certTrackings: CertificationTrackingRecord[];
  assessments: Assessment[];
  profiles: ExtendedProfile[];
  frameworks: ExtendedQualificationFramework[];
  awardingBodies: AwardingBody[];
  agencies: AssessmentAgency[];
  onReload: () => Promise<void>;
  onBanner: (b: { type: 'success' | 'error'; text: string } | null) => void;
}) {
  const [filter, setFilter] = useState<'all' | CertificationProcessingStatus>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Create tracking record for an existing assessment
  const [newAssessmentId, setNewAssessmentId] = useState('');
  const [newAbId, setNewAbId] = useState('');
  const [newAaId, setNewAaId] = useState('');

  // Update form
  const [nextStatus, setNextStatus] = useState<CertificationProcessingStatus>('submitted_to_ab');
  const [extRef, setExtRef] = useState('');
  const [abNotes, setAbNotes] = useState('');
  const [certRef, setCertRef] = useState('');
  const [certIssueDate, setCertIssueDate] = useState('');

  const profMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  const fwMap = useMemo(() => new Map(frameworks.map((f) => [f.id, f])), [frameworks]);
  const abMap = useMemo(() => new Map(awardingBodies.map((a) => [a.id, a])), [awardingBodies]);
  const aaMap = useMemo(() => new Map(agencies.map((a) => [a.id, a])), [agencies]);
  const assessMap = useMemo(() => new Map(assessments.map((a) => [a.id, a])), [assessments]);

  const trackedAssessmentIds = useMemo(
    () => new Set(certTrackings.map((c) => c.assessment_id)),
    [certTrackings]
  );
  const untrackedAssessments = useMemo(
    () => assessments.filter((a) => !trackedAssessmentIds.has(a.id)),
    [assessments, trackedAssessmentIds]
  );

  const filtered = useMemo(() => {
    return certTrackings.filter((c) => (filter === 'all' ? true : c.processing_status === filter));
  }, [certTrackings, filter]);

  const handleInitTracking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAssessmentId) return;
    const asmt = assessMap.get(newAssessmentId);
    if (!asmt) return;
    const fw = fwMap.get(asmt.framework_id);
    const chosenAbId = newAbId || fw?.awarding_body_id || null;
    if (chosenAbId) {
      const ab = abMap.get(chosenAbId);
      if (ab && (ab.org_status || 'pending_verification') !== 'approved') {
        onBanner({ type: 'error', text: 'Selected Awarding Body must be Approved before coordinating certification.' });
        return;
      }
    }

    setBusy(true);
    onBanner(null);
    try {
      const initialStatus: CertificationProcessingStatus = asmt.signed_off
        ? 'ready_for_submission'
        : 'awaiting_assessor_sign_off';
      const { data, error } = await supabase
        .from('certification_tracking')
        .insert({
          candidate_id: asmt.candidate_id,
          framework_id: asmt.framework_id,
          awarding_body_id: chosenAbId,
          assessment_agency_id: newAaId || null,
          assessment_id: asmt.id,
          assessor_signed_off: Boolean(asmt.signed_off),
          processing_status: initialStatus,
          updated_by: adminId,
        })
        .select('id')
        .single();
      if (error) throw error;

      await supabase.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'admin',
        action: 'certification_tracking_created',
        entity_type: 'certification_tracking',
        entity_id: data.id,
        summary: `Initiated external certification tracking for assessment ${asmt.id.slice(0, 8)} (${initialStatus})`,
      });
      setNewAssessmentId('');
      setNewAbId('');
      setNewAaId('');
      onBanner({ type: 'success', text: 'Certification tracking record created.' });
      await onReload();
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Failed to create tracking record.' });
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateTracking = async (rec: CertificationTrackingRecord) => {
    const asmt = assessMap.get(rec.assessment_id);
    const signedOff = Boolean(asmt?.signed_off || rec.assessor_signed_off);

    // Enforce human assessor sign-off before external AB submission or approval
    const postSignOffStatuses: CertificationProcessingStatus[] = [
      'ready_for_submission',
      'submitted_to_ab',
      'under_ab_review',
      'additional_info_requested',
      'certification_approved',
      'certification_not_approved',
      'certificate_issued',
    ];
    if (postSignOffStatuses.includes(nextStatus) && !signedOff) {
      onBanner({
        type: 'error',
        text: 'Cannot submit to Awarding Body or record AB outcome before the human assessor signs off the assessment.',
      });
      return;
    }

    // Never mark approved/issued without AB confirmation details
    if (
      (nextStatus === 'certification_approved' || nextStatus === 'certificate_issued') &&
      !abNotes.trim()
    ) {
      onBanner({
        type: 'error',
        text: 'Please record the official Awarding Body confirmation note before marking certification approved or issued.',
      });
      return;
    }
    if (nextStatus === 'certificate_issued' && (!certRef.trim() || !certIssueDate)) {
      onBanner({
        type: 'error',
        text: 'Official certificate reference number and issue date supplied by the Awarding Body are required.',
      });
      return;
    }

    setBusy(true);
    onBanner(null);
    try {
      const nowIso = new Date().toISOString();
      const patch: Record<string, unknown> = {
        assessor_signed_off: signedOff,
        processing_status: nextStatus,
        external_reference_no: extRef.trim(),
        ab_decision_notes: abNotes.trim(),
        certificate_reference: certRef.trim(),
        certificate_issue_date: certIssueDate || null,
        updated_by: adminId,
        updated_at: nowIso,
      };
      if (nextStatus === 'submitted_to_ab' && !rec.submitted_to_ab_at) {
        patch.submitted_to_ab_at = nowIso;
      }
      if (
        ['certification_approved', 'certification_not_approved', 'certificate_issued'].includes(nextStatus) &&
        !rec.ab_decision_received_at
      ) {
        patch.ab_decision_received_at = nowIso;
      }

      const { error } = await supabase
        .from('certification_tracking')
        .update(patch)
        .eq('id', rec.id);
      if (error) throw error;

      await supabase.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'admin',
        action: `certification_status_${nextStatus}`,
        entity_type: 'certification_tracking',
        entity_id: rec.id,
        summary: `Updated external certification tracking -> ${nextStatus}${certRef.trim() ? ` (Cert Ref: ${certRef.trim()})` : ''}`,
      });

      setEditingId(null);
      onBanner({ type: 'success', text: `Certification status updated to "${CERT_STATUS_META[nextStatus].label}".` });
      await onReload();
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#FFFBEB] rounded-[12px] border border-[#FDE68A] px-4 py-3 flex items-start gap-2.5 text-[12px] text-[#92400E]">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
        <div>
          <strong>Certification boundary:</strong> Skill2Qualify never generates official certificates or marks certification approved without confirmed external Awarding Body authority and prior human assessor sign-off.
        </div>
      </div>

      {/* Initiate tracking for an assessment */}
      {untrackedAssessments.length > 0 && (
        <form onSubmit={handleInitTracking} className="bg-white rounded-[12px] border border-[#111827]/10 p-4 space-y-3">
          <div className="text-[13px] font-medium text-[#111827] flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-[#1D5FA7]" />
            <span>Start External Certification Tracking for an Assessment</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <select
              required
              value={newAssessmentId}
              onChange={(e) => setNewAssessmentId(e.target.value)}
              className="sm:col-span-2 h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[12px] bg-white"
            >
              <option value="">Select assessment...</option>
              {untrackedAssessments.map((a) => {
                const cand = profMap.get(a.candidate_id);
                const fw = fwMap.get(a.framework_id);
                return (
                  <option key={a.id} value={a.id}>
                    {cand?.full_name || cand?.email || 'Candidate'} — {fw?.title || 'Qualification'} ({a.signed_off ? 'Signed off' : a.status})
                  </option>
                );
              })}
            </select>
            <select
              value={newAbId}
              onChange={(e) => setNewAbId(e.target.value)}
              className="h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[12px] bg-white"
            >
              <option value="">Awarding Body (auto/select)...</option>
              {awardingBodies.map((ab) => (
                <option key={ab.id} value={ab.id}>
                  {ab.name} ({ab.org_status || 'pending'})
                </option>
              ))}
            </select>
            <select
              value={newAaId}
              onChange={(e) => setNewAaId(e.target.value)}
              className="h-9 px-3 rounded-[8px] border border-[#111827]/15 text-[12px] bg-white"
            >
              <option value="">Coordinating AA (optional)...</option>
              {agencies.map((aa) => (
                <option key={aa.id} value={aa.id}>{aa.name}</option>
              ))}
            </select>
          </div>
          <button type="submit" disabled={busy || !newAssessmentId} className="h-8 px-3.5 rounded-[6px] bg-[#0B2545] disabled:opacity-50 text-white text-[12px] font-medium">
            Create Tracking Record
          </button>
        </form>
      )}

      {/* Status filter pills */}
      <div className="bg-white rounded-[12px] border border-[#111827]/10 p-3 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`h-7 px-2.5 rounded-[6px] text-[12px] font-medium ${filter === 'all' ? 'bg-[#0B2545] text-white' : 'bg-[#F4F6F9] text-[#475569]'}`}
        >
          All ({certTrackings.length})
        </button>
        {(Object.keys(CERT_STATUS_META) as CertificationProcessingStatus[]).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`h-7 px-2.5 rounded-[6px] text-[11px] font-medium ${filter === st ? 'bg-[#0B2545] text-white' : 'bg-[#F4F6F9] text-[#475569]'}`}
          >
            {CERT_STATUS_META[st].label}
          </button>
        ))}
      </div>

      {/* Tracking list */}
      <div className="bg-white rounded-[12px] border border-[#111827]/10 divide-y divide-[#111827]/10">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-[13px] text-[#64748B]">No certification tracking records match this filter.</div>
        ) : (
          filtered.map((rec) => {
            const cand = profMap.get(rec.candidate_id);
            const fw = fwMap.get(rec.framework_id);
            const ab = rec.awarding_body_id ? abMap.get(rec.awarding_body_id) : null;
            const aa = rec.assessment_agency_id ? aaMap.get(rec.assessment_agency_id) : null;
            const meta = CERT_STATUS_META[rec.processing_status] || CERT_STATUS_META.awaiting_assessor_sign_off;
            const isEditing = editingId === rec.id;

            return (
              <div key={rec.id} className="p-5 space-y-3 text-[13px]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Award className="w-4 h-4 text-[#0B2545]" strokeWidth={1.5} />
                      <strong className="text-[14px] text-[#111827]">{cand?.full_name || cand?.email || 'Candidate'}</strong>
                      <span className={`px-2 py-0.5 rounded-[6px] text-[11px] font-medium border ${meta.cls}`}>{meta.label}</span>
                      {rec.assessor_signed_off && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#15803D]">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Assessor signed off
                        </span>
                      )}
                    </div>
                    <div className="text-[12px] text-[#475569]">
                      Qualification: <strong>{fw?.title || 'Qualification'}</strong> ({fw?.qualification_code || 'Demo'}) · AB: {ab?.name || 'Not assigned'}{aa ? ` · AA: ${aa.name}` : ''}
                    </div>
                    <div className="text-[12px] text-[#64748B] flex flex-wrap gap-x-4 gap-y-0.5">
                      {rec.external_reference_no && <span>Ext Ref: {rec.external_reference_no}</span>}
                      {rec.submitted_to_ab_at && <span>Submitted: {new Date(rec.submitted_to_ab_at).toLocaleDateString()}</span>}
                      {rec.certificate_reference && <span className="text-[#047857] font-medium">Certificate Ref: {rec.certificate_reference}</span>}
                      {rec.certificate_issue_date && <span>Issued: {rec.certificate_issue_date}</span>}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (isEditing) {
                        setEditingId(null);
                      } else {
                        setEditingId(rec.id);
                        setNextStatus(rec.processing_status);
                        setExtRef(rec.external_reference_no || '');
                        setAbNotes(rec.ab_decision_notes || '');
                        setCertRef(rec.certificate_reference || '');
                        setCertIssueDate(rec.certificate_issue_date || '');
                      }
                    }}
                    className="h-8 px-3 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[12px] font-medium"
                  >
                    {isEditing ? 'Cancel' : 'Update Status'}
                  </button>
                </div>

                {isEditing && (
                  <div className="pt-3 border-t border-[#111827]/10 space-y-2.5 bg-[#F8FAFC] p-3.5 rounded-[8px]">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <select
                        value={nextStatus}
                        onChange={(e) => setNextStatus(e.target.value as CertificationProcessingStatus)}
                        className="h-9 px-2.5 rounded border border-[#111827]/15 text-[12px] bg-white"
                      >
                        {(Object.entries(CERT_STATUS_META) as [CertificationProcessingStatus, { label: string }][]).map(
                          ([k, v]) => (
                            <option key={k} value={k}>{v.label}</option>
                          )
                        )}
                      </select>
                      <input type="text" value={extRef} onChange={(e) => setExtRef(e.target.value)} placeholder="External AB application / ref no." className="h-9 px-2.5 rounded border border-[#111827]/15 text-[12px] bg-white" />
                      <input type="text" value={certRef} onChange={(e) => setCertRef(e.target.value)} placeholder="Official AB certificate ref (when issued)" className="h-9 px-2.5 rounded border border-[#111827]/15 text-[12px] bg-white" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input type="text" value={abNotes} onChange={(e) => setAbNotes(e.target.value)} placeholder="AB confirmation / decision notes (required for approval/issue)" className="sm:col-span-2 h-9 px-2.5 rounded border border-[#111827]/15 text-[12px] bg-white" />
                      <input type="date" value={certIssueDate} onChange={(e) => setCertIssueDate(e.target.value)} className="h-9 px-2.5 rounded border border-[#111827]/15 text-[12px] bg-white" />
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleUpdateTracking(rec)}
                      className="h-8 px-3.5 rounded-[6px] bg-[#0B2545] text-white text-[12px] font-medium"
                    >
                      Save Status &amp; Audit Log
                    </button>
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
